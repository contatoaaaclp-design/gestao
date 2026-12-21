import { expect, it, vi } from "vitest";
import { DB, HttpError, type Env } from "../worker/db";
import { beginHandover, executeHandover } from "../worker/handover";
import { boardWrite, itemWrite, type Actor } from "../worker/auth";
import { marineBoards, departmentAccounts } from "../shared/marine";
import { newItem, type Board } from "../shared/model";

function setup() {
  const records = new Map<string, any>();
  const db = new DB({} as Env);
  const rows = (p: string) =>
    [...records]
      .filter(
        ([k]) => k.startsWith(p + "/") && !k.slice(p.length + 1).includes("/"),
      )
      .map(([, v]) => structuredClone(v));
  vi.spyOn(db, "get").mockImplementation(async (p) =>
    structuredClone(records.get(p) ?? null),
  );
  vi.spyOn(db, "versioned").mockImplementation(async (p) =>
    records.has(p)
      ? { data: structuredClone(records.get(p)), updateTime: "v1" }
      : null,
  );
  vi.spyOn(db, "scan").mockImplementation(async (p, n, after = "") =>
    rows(p)
      .sort((a, b) => a.id.localeCompare(b.id))
      .filter((v) => v.id > after)
      .slice(0, n),
  );
  vi.spyOn(db, "set").mockImplementation(async (p, v) => {
    records.set(p, structuredClone(v));
  });
  vi.spyOn(db, "commit").mockImplementation(async (writes) => {
    if (writes.some((w) => w.create && records.has(w.path)))
      throw new HttpError(409, "Conflito");
    for (const w of writes) records.set(w.path, structuredClone(w.data));
  });
  for (const board of marineBoards("2027-01-01"))
    records.set(`boards/${board.id}`, board);
  records.set("members/old", { id: "old", active: true, role: "member" });
  const actor: Actor = {
    uid: "mesa",
    member: {
      id: "mesa",
      department: "Mesa",
      name: "Mesa",
      email: "contato.aaaclp@gmail.com",
      role: "admin",
      active: true,
      capacity: 0,
    },
    connector: false,
    scopes: [],
    boardIds: [],
  };
  const input = {
    year: 2027,
    newYear: 2028,
    outgoingIds: ["old"],
    copyOpen: true,
    invitations: departmentAccounts.map((a) => ({
      email: a.email,
      name: a.department,
      department: a.department,
      role: a.role,
    })),
  };
  return { db, records, actor, input };
}
it("executa na ordem, retoma cada lote, audita e clona sem concluídos ou credenciais", async () => {
  const { db, records, actor, input } = setup();
  for (let n = 0; n < 25; n++)
    records.set(`connectorTokens/t${n}`, { id: `t${n}`, revoked: false });
  const board = records.get("boards/marine-2027-dir-esportes");
  for (let n = 0; n < 15; n++) {
    const item = {
      ...newItem(board.id, "Item " + n, board.groups[0]),
      id: "i" + String(n).padStart(2, "0"),
      status: n === 0 ? "Feito" : "Em andamento",
      owner: "old",
    };
    records.set(`boards/${board.id}/items/${item.id}`, item);
  }
  await beginHandover(db, actor, input);
  let plan = await executeHandover(db, actor, 2027);
  expect(plan.step).toBe(0);
  expect(records.get("members/old").active).toBe(true);
  records.set(`backups/${plan.backupId}`, { id: plan.backupId });
  for (let n = 0; n < 40 && plan.step < 6; n++)
    plan = await executeHandover(db, actor, 2027);
  expect(plan.step).toBe(6);
  expect(plan.audit.map((a) => a.step)).toEqual([0, 1, 2, 3, 4, 5]);
  expect(plan.audit.every((a) => a.by === actor.uid && a.at)).toBe(true);
  expect(
    [...records]
      .filter(([k]) => k.startsWith("connectorTokens/"))
      .every(([, v]) => v.revoked),
  ).toBe(true);
  expect(records.get("members/old").active).toBe(false);
  expect(
    [...records.keys()].filter((k) => k.startsWith("invitations/")),
  ).toHaveLength(6);
  expect(records.get("boards/" + board.id).readOnly).toBe(true);
  expect(records.get("boards/marine-2028-dir-esportes").teamIds).toEqual(
    board.teamIds,
  );
  expect(records.has("boards/marine-2028-dir-esportes/items/i00")).toBe(false);
  expect(records.get("boards/marine-2028-dir-esportes/items/i01").owner).toBe(
    "",
  );
  expect(
    [...records.keys()].filter((k) =>
      k.startsWith("boards/marine-2028-dir-esportes/items/"),
    ),
  ).toHaveLength(14);
  expect(records.get("scheduler/handover").active).toBe(false);
  const count = records.size;
  await executeHandover(db, actor, 2027);
  expect(records.size).toBe(count);
});
it("nega membro, auto-suspensão, plano repetido e alteração dos perfis institucionais", async () => {
  const { db, actor, input } = setup();
  await expect(
    beginHandover(
      db,
      { ...actor, member: { ...actor.member, role: "member" } },
      input,
    ),
  ).rejects.toMatchObject({ status: 403 });
  await expect(
    beginHandover(db, actor, { ...input, outgoingIds: [actor.uid] }),
  ).rejects.toMatchObject({ status: 400 });
  await expect(
    beginHandover(db, actor, {
      ...input,
      invitations: input.invitations.map((i, n) =>
        n === 1 ? { ...i, role: "admin" } : i,
      ),
    }),
  ).rejects.toMatchObject({ status: 400 });
  await beginHandover(db, actor, input);
  await expect(beginHandover(db, actor, input)).rejects.toMatchObject({
    status: 409,
  });
});
it("bloqueia edição de itens e estrutura arquivada inclusive pela mesa", () => {
  const { actor } = setup();
  const board = { ...marineBoards("2027-01-01")[0], readOnly: true } as Board;
  expect(() => boardWrite(actor, board)).toThrow();
  expect(() => itemWrite(actor, board, { owner: actor.uid })).toThrow();
});
