import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DB, HttpError, type Env } from "../worker/db";
import { startBackup, tickBackup, backupRoute } from "../worker/backups";
import { restoreBackup } from "../scripts/restore";
import { backupOverdue } from "../shared/backup";

function memory(initial: [string, any][] = []) {
  const records = new Map(initial);
  const db = new DB({
    SUPABASE_URL: "https://storage.test",
    SUPABASE_SERVICE_ROLE_KEY: "sb_secret_test",
  } as Env);
  const rows = (path: string) =>
    [...records]
      .filter(
        ([key]) =>
          key.startsWith(path + "/") &&
          !key.slice(path.length + 1).includes("/"),
      )
      .map(([, value]) => structuredClone(value));
  vi.spyOn(db, "get").mockImplementation(async (p) =>
    structuredClone(records.get(p) ?? null),
  );
  vi.spyOn(db, "versioned").mockImplementation(async (p) =>
    records.has(p)
      ? { data: structuredClone(records.get(p)), updateTime: "v1" }
      : null,
  );
  vi.spyOn(db, "set").mockImplementation(async (p, value) => {
    records.set(p, structuredClone(value));
  });
  vi.spyOn(db, "remove").mockImplementation(async (p) => {
    records.delete(p);
  });
  vi.spyOn(db, "list").mockImplementation(async (p, n = 200) =>
    rows(p).slice(0, n),
  );
  vi.spyOn(db, "scan").mockImplementation(async (p, n, after = "") =>
    rows(p)
      .sort((a, b) => a.id.localeCompare(b.id))
      .filter((r) => r.id > after)
      .slice(0, n),
  );
  vi.spyOn(db, "commit").mockImplementation(async (writes) => {
    if (writes.some((w) => w.create && records.has(w.path)))
      throw new HttpError(409, "Conflito");
    for (const w of writes) records.set(w.path, structuredClone(w.data));
  });
  return { db, records };
}
let objects: Map<string, string>;
beforeEach(() => {
  objects = new Map();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const key = url.split("/storage/v1")[1];
      if (init.method === "POST") {
        objects.set(key, String(init.body));
        return Response.json({});
      }
      if (init.method === "DELETE") {
        for (const prefix of JSON.parse(String(init.body)).prefixes)
          objects.delete("/object/gestao/" + prefix);
        return Response.json({});
      }
      return objects.has(key)
        ? new Response(objects.get(key))
        : new Response("missing", { status: 404 });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());
async function finish(db: DB) {
  for (let i = 0; i < 100; i++) {
    await tickBackup(db);
    if (!(await db.get<any>("scheduler/backup"))?.id) return;
  }
  throw Error("O backup não concluiu");
}
it("gera pelo cron, pagina todos os registros e restaura em destino vazio sem credenciais", async () => {
  const source = memory([
    [
      "boards/b",
      { id: "b", accessPolicy: "mesa", memberIds: ["ana"], formKey: "secret" },
    ],
    [
      "members/ana",
      { id: "ana", role: "admin", teamIds: ["mesa"], password: "secret" },
    ],
    ["teams/mesa", { id: "mesa", memberIds: ["ana"] }],
    [
      "proposals/p",
      { id: "p", boardId: "b", state: "pending", tokenId: "secret" },
    ],
    ["boards/b/comments/c", { id: "c", text: "Comentário" }],
    ["boards/b/activities/a", { id: "a", text: "Histórico" }],
    ["boards/b/finance/e", { id: "e", amountCents: 1000 }],
    ["connectorTokens/secret", { id: "secret", token: "never" }],
    ...Array.from({ length: 205 }, (_, n): [string, any] => {
      const id = "i" + String(n).padStart(3, "0");
      return [`boards/b/items/${id}`, { id, name: "Item " + n }];
    }),
  ]);
  await finish(source.db);
  const info: any = [...source.records].find(([key]) =>
    key.startsWith("backups/"),
  )![1];
  const raw = objects.get(`/object/gestao/backups/${info.id}.json`)!;
  expect(new TextEncoder().encode(raw).length).toBe(info.size);
  expect(raw).not.toMatch(/password|formKey|tokenId|secret|never/);
  const backup = JSON.parse(raw);
  expect(backup.collections.b.items).toHaveLength(205);
  const target = memory();
  await restoreBackup(target.db, backup);
  expect(target.records.get("boards/b").accessPolicy).toBe("mesa");
  expect(target.records.get("members/ana").teamIds).toEqual(["mesa"]);
  expect(target.records.get("proposals/p").state).toBe("pending");
  expect(target.records.get("boards/b/comments/c").text).toBe("Comentário");
  expect(target.records.get("boards/b/activities/a").text).toBe("Histórico");
  expect(target.records.get("boards/b/finance/e").amountCents).toBe(1000);
  expect(target.records.get("boards/b/items/i204").name).toBe("Item 204");
  await expect(restoreBackup(target.db, backup)).rejects.toThrow(
    "contém quadros",
  );
  const count = objects.size;
  await tickBackup(source.db);
  expect(objects.size).toBe(count); // same month is not re-created
});
it("retém apenas as três últimas cópias completas", async () => {
  const { db, records } = memory();
  for (let n = 1; n <= 4; n++) {
    await startBackup(db, "ana");
    await finish(db);
    // Stable distinct timestamps even when the test completes within one millisecond.
    const copies = [...records].filter(([key]) => key.startsWith("backups/"));
    copies.at(-1)![1].createdAt = `2026-12-${20 + n}T00:00:00Z`;
  }
  expect(
    [...records.keys()].filter((key) => key.startsWith("backups/")),
  ).toHaveLength(3);
  expect(objects.size).toBe(3);
});
it("retoma após falha de armazenamento sem publicar uma cópia incompleta", async () => {
  const { db, records } = memory();
  vi.mocked(fetch).mockResolvedValueOnce(
    new Response("unavailable", { status: 503 }),
  );
  await expect(tickBackup(db)).rejects.toThrow();
  expect([...records.keys()].some((key) => key.startsWith("backups/"))).toBe(
    false,
  );
  await finish(db);
  expect([...records.keys()].some((key) => key.startsWith("backups/"))).toBe(
    true,
  );
});
it("nega download a membros e conectores e oculta objetos sem metadados", async () => {
  const { db } = memory();
  const actor: any = {
    uid: "ana",
    member: { role: "member" },
    connector: false,
  };
  await expect(
    backupRoute(new Request("https://app/backups"), db, actor, "/backups"),
  ).rejects.toMatchObject({ status: 403 });
  actor.member.role = "admin";
  actor.connector = true;
  await expect(
    backupRoute(new Request("https://app/backups"), db, actor, "/backups"),
  ).rejects.toMatchObject({ status: 403 });
  actor.connector = false;
  await expect(
    backupRoute(
      new Request("https://app/backups/missing"),
      db,
      actor,
      "/backups/missing",
    ),
  ).rejects.toMatchObject({ status: 404 });
});
it("recusa destino com membros e valida caminhos antes de escrever", async () => {
  const backup = {
    version: 1,
    boards: [],
    collections: {},
    members: [{ id: "../bad" }],
  };
  const target = memory();
  await expect(restoreBackup(target.db, backup)).rejects.toThrow(
    "Identificador",
  );
  expect(target.db.set).not.toHaveBeenCalled();
  const nonempty = memory([["members/ana", { id: "ana" }]]);
  await expect(restoreBackup(nonempty.db, backup)).rejects.toThrow(
    "contém registros",
  );
});
it("avisa quando não há cópia ou a última tem mais de 35 dias", () => {
  const at = Date.parse("2026-12-21T12:00:00Z");
  expect(backupOverdue(undefined, at)).toBe(true);
  expect(backupOverdue("2026-11-16T12:00:00Z", at)).toBe(false);
  expect(backupOverdue("2026-11-16T11:59:59Z", at)).toBe(true);
});

it("pausa falha permanente de tamanho sem repetir tráfego até nova solicitação manual", async () => {
  const { db, records } = memory([
    ["members/large", { id: "large", name: "x".repeat(10 * 1024 * 1024) }],
  ]);
  await expect(tickBackup(db)).rejects.toMatchObject({ status: 413 });
  const job = records.get("scheduler/backup");
  expect(job.blocked).toBe(true);
  await tickBackup(db);
  expect(fetch).not.toHaveBeenCalled();
  await startBackup(db, "mesa");
  expect(records.get("scheduler/backup")).toMatchObject({
    id: job.id,
    blocked: false,
    stage: 0,
  });
});
