import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { DB, HttpError, digest, type Env } from "../worker/db";
import { authenticate, boardAccess, type Actor } from "../worker/auth";
import { saveItem, saveBoard, approveProposal } from "../worker/operations";
import { recordMeetingAction, marineRoute } from "../worker/marine";
import { route } from "../worker/index";
import { marineBoards, needsAttention } from "../shared/marine";
import {
  type Board,
  type Item,
  type Member,
  newItem,
  canAccess,
  canEditItem,
} from "../shared/model";
import { mapMarineItem } from "../scripts/import-marine";
import { seedMarine } from "../scripts/seed-marine";
import { restoreBackup } from "../scripts/restore";
let records: Map<string, any>;
let db: DB;
let boards: Board[];
const mesa: Member = {
  id: "mesa",
  email: "contato.aaaclp@gmail.com",
  name: "Mesa",
  role: "admin",
  active: true,
  capacity: 0,
  department: "Mesa",
  teamIds: ["mesa"],
};
const sports: Member = {
  id: "sports",
  email: "esportes.aaaclp@gmail.com",
  name: "Esportes",
  role: "member",
  active: true,
  capacity: 0,
  department: "Esportes",
  teamIds: ["dir-esportes"],
};
const actor = (m: Member): Actor => ({
  uid: m.id,
  member: m,
  connector: false,
  scopes: [],
  boardIds: [],
});
const env = {} as Env;
const board = (key: string) =>
  boards.find((b) => b.id === `marine-2027-${key}`)!;
const listing = (path: string, n = 1000) =>
  [...records.entries()]
    .filter(
      ([k]) =>
        k.startsWith(path + "/") && !k.slice(path.length + 1).includes("/"),
    )
    .slice(0, n)
    .map(([, v]) => structuredClone(v));
beforeEach(() => {
  boards = marineBoards("2026-12-20T12:00:00Z");
  records = new Map(boards.map((b) => [`boards/${b.id}`, b]));
  records.set("members/mesa", mesa);
  records.set("members/sports", sports);
  db = new DB(env);
  vi.spyOn(DB.prototype, "get").mockImplementation(async (p) =>
    structuredClone(records.get(p) ?? null),
  );
  vi.spyOn(DB.prototype, "set").mockImplementation(async (p, v) => {
    records.set(p, structuredClone(v));
  });
  vi.spyOn(DB.prototype, "remove").mockImplementation(async (p) => {
    records.delete(p);
  });
  vi.spyOn(DB.prototype, "list").mockImplementation(async (p, n) =>
    listing(p, n),
  );
  vi.spyOn(DB.prototype, "page").mockImplementation(async (p, n) => ({
    items: listing(p, n),
    nextPageToken: "",
  }));
  vi.spyOn(DB.prototype, "query").mockImplementation(
    async (p, filters = [], n) =>
      listing(p, n).filter((v) => filters.every((f) => v[f.field] === f.value)),
  );
  vi.spyOn(DB.prototype, "versioned").mockImplementation(async (p) =>
    records.has(p)
      ? { data: structuredClone(records.get(p)), updateTime: "v1" }
      : null,
  );
  vi.spyOn(DB.prototype, "commit").mockImplementation(async (writes) => {
    for (const w of writes)
      if (w.create && records.has(w.path)) throw new HttpError(409, "Conflito");
    for (const w of writes) records.set(w.path, structuredClone(w.data));
  });
});
afterEach(() => vi.restoreAllMocks());
describe("Marine: estrutura e permissões", () => {
  it("cria 12 quadros e 6 equipes sem itens ou contas pessoais da mesa", async () => {
    records = new Map();
    expect(await seedMarine(db)).toEqual({
      boards: 12,
      teams: 6,
      itemsCreated: 0,
    });
    expect(listing("boards")).toHaveLength(12);
    expect(listing("teams")).toHaveLength(6);
    expect(listing("members")).toHaveLength(0);
    expect(listing("invitations")).toHaveLength(6);
    expect(
      [...records.keys()].filter((k) => k.includes("/items/")),
    ).toHaveLength(0);
    await seedMarine(db);
    expect(listing("invitations")).toHaveLength(6);
  });
  it("financeiro permanece exclusivo da mesa mesmo se houver associação indevida", async () => {
    const financial = {
      ...board("financeiro"),
      visibility: "team" as const,
      memberIds: [sports.id],
      teamIds: sports.teamIds,
    };
    records.set(`boards/${financial.id}`, financial);
    expect(canAccess(financial, sports.id, sports.role, sports.teamIds)).toBe(
      false,
    );
    await expect(
      boardAccess(db, actor(sports), financial.id),
    ).rejects.toMatchObject({ status: 403 });
    expect(await boardAccess(db, actor(mesa), financial.id)).toEqual(financial);
  });
  it("diretoria lê compartilhados, edita atribuídos e não altera quadro alheio", async () => {
    const shared = board("semestre-1");
    const item = {
      ...newItem(shared.id, "Real", shared.groups[0]),
      department: "Esportes",
    };
    records.set(`boards/${shared.id}/items/${item.id}`, item);
    expect(canEditItem(shared, item, sports)).toBe(true);
    expect(
      canEditItem(shared, { ...item, department: "Eventos" }, sports),
    ).toBe(false);
    await expect(
      saveItem(db, actor(sports), shared, item.id, { name: "Editada" }),
    ).resolves.toMatchObject({ name: "Editada" });
    await expect(
      saveItem(db, actor(sports), shared, item.id, {
        name: "Mover",
        department: "Eventos",
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      saveBoard(db, actor(sports), shared.id, shared),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      boardAccess(db, actor(sports), board("dir-eventos").id),
    ).rejects.toMatchObject({ status: 403 });
  });
  it("encaminhamento sem prazo não ganha data e não duplica ao repetir", async () => {
    const source = board("atas"),
      target = board("dir-esportes");
    const meeting = {
      ...newItem(source.id, "Reunião", source.groups[0]),
      id: "meeting",
      values: { link: "https://drive.google.com/file/d/ata/view" },
    };
    records.set(`boards/${source.id}/items/meeting`, meeting);
    const input = {
      name: "Encaminhamento",
      targetBoardId: target.id,
      department: "Esportes",
      agendaReviewed: true,
    };
    const result = await recordMeetingAction(
      db,
      actor(mesa),
      source,
      "meeting",
      "action",
      input,
    );
    expect(result.item.due).toBe("");
    expect(result.item.start).toBe("");
    expect(result.item.owner).toBe("");
    expect(
      (
        await recordMeetingAction(
          db,
          actor(mesa),
          source,
          "meeting",
          "action",
          input,
        )
      ).alreadyCreated,
    ).toBe(true);
    expect(
      listing(`boards/${source.id}/items`).filter(
        (i) => i.parentId === "meeting",
      ),
    ).toHaveLength(1);
    expect(listing(`boards/${target.id}/items`)).toHaveLength(1);
  });
  it("exige a ata antes de gerar encaminhamento", async () => {
    const source = board("atas");
    records.set(
      `boards/${source.id}/items/meeting`,
      newItem(source.id, "Reunião", source.groups[0]),
    );
    await expect(
      recordMeetingAction(db, actor(mesa), source, "meeting", "a", {
        name: "Ação",
        targetBoardId: board("dir-esportes").id,
        department: "Esportes",
        agendaReviewed: true,
      }),
    ).rejects.toMatchObject({ status: 400 });
  });
  it("preserva datas desconhecidas, IDs estáveis e mantém orçamento fora das células", async () => {
    const source = {
      external_id: "source-stable",
      title: "Inter Bixos",
      group: "Pendentes",
      prazo: "2027-03-01",
      notas: "Notas reais",
      extra_monday: { Orçamento: "50" },
    };
    const a = await mapMarineItem(source, board("semestre-1"), "confirm"),
      b = await mapMarineItem(source, board("semestre-1"), "confirm");
    expect(a.id).toBe(b.id);
    expect(a.due).toBe("");
    expect(a.start).toBe("");
    expect(JSON.stringify(a)).not.toContain("Orçamento");
    expect(a.values.notes).toBe("Notas reais");
  });
  it("destaca vencidos e parados; ignora feitos e excluídos", () => {
    const item = { ...newItem("b", "Tarefa"), due: "2027-02-01" };
    expect(needsAttention(item, "2027-02-02")).toBe(true);
    expect(needsAttention({ ...item, status: "Feito" }, "2027-02-02")).toBe(
      false,
    );
    expect(
      needsAttention(
        {
          ...item,
          due: "",
          status: "Parado",
          updatedAt: "2027-01-01T12:00:00Z",
        },
        "2027-02-02",
      ),
    ).toBe(true);
  });
  it("restaura em destino vazio e recusa destino ocupado sem sobrescrever", async () => {
    records = new Map();
    const b = board("dir-esportes"),
      item = newItem(b.id, "Restaurada", b.groups[0]);
    const backup = {
      version: 1,
      boards: [b],
      members: [sports],
      teams: [],
      collections: {
        [b.id]: {
          items: [item],
          templates: [{ id: "template", name: "Treino" }],
        },
      },
    };
    await restoreBackup(db, backup);
    expect(records.get(`boards/${b.id}/items/${item.id}`).name).toBe(
      "Restaurada",
    );
    expect(records.has(`boards/${b.id}/templates/template`)).toBe(true);
    await expect(restoreBackup(db, backup)).rejects.toThrow("contém quadros");
  });
});
describe("Muse Marine", () => {
  async function credential(member = mesa, scope = ["read", "propose"]) {
    const raw = "gst_test_marine_credential";
    const hash = await digest(raw);
    records.set(`connectorTokens/${hash}`, {
      id: hash,
      userId: member.id,
      name: "Muse de teste",
      scopes: scope,
      boardIds: boards.map((b) => b.id),
      expiresAt: "2099-01-01",
      revoked: false,
    });
    return { raw, hash };
  }
  it("lista sem financeiro para diretoria e filtra vencidos", async () => {
    const { raw } = await credential(sports);
    const headers = { Authorization: `Bearer ${raw}` };
    const response = await route(
      new Request("https://test/api/v1/connector/boards", { headers }),
      env,
    );
    const data = (await response.json()) as any;
    expect(
      data.boards.some((b: Board) => b.id === board("financeiro").id),
    ).toBe(false);
    const b = board("semestre-1");
    for (const [id, due] of [
      ["late", "2001-01-01"],
      ["future", "2099-01-01"],
    ])
      records.set(`boards/${b.id}/items/${id}`, {
        ...newItem(b.id, id, b.groups[0]),
        id,
        due,
        department: "Esportes",
      });
    const page = (await (
      await route(
        new Request(
          `https://test/api/v1/connector/boards/${b.id}/items?overdue=true&department=Esportes`,
          { headers },
        ),
        env,
      )
    ).json()) as any;
    expect(page.items.map((i: Item) => i.id)).toEqual(["late"]);
  });
  it("registra antes/depois, só executa após confirmação e bloqueia revogação", async () => {
    const { raw, hash } = await credential();
    const b = board("semestre-1"),
      item = { ...newItem(b.id, "Original", b.groups[0]), id: "task" };
    records.set(`boards/${b.id}/items/task`, item);
    const response = await route(
      new Request("https://test/api/v1/connector/proposals", {
        method: "POST",
        headers: { Authorization: `Bearer ${raw}` },
        body: JSON.stringify({
          boardId: b.id,
          itemId: "task",
          action: "update",
          payload: { status: "Em andamento" },
          idempotencyKey: "stable-action",
        }),
      }),
      env,
    );
    expect(response.status).toBe(201);
    const p = (await response.json()) as any;
    expect(p.before.status).toBe("Não iniciado");
    expect(p.after.status).toBe("Em andamento");
    expect(records.get(`boards/${b.id}/items/task`).status).toBe(
      "Não iniciado",
    );
    records.set(`connectorTokens/${hash}`, {
      ...records.get(`connectorTokens/${hash}`),
      revoked: true,
    });
    await expect(
      authenticate(
        new Request("https://test", {
          headers: { Authorization: `Bearer ${raw}` },
        }),
        env,
        db,
      ),
    ).rejects.toMatchObject({ status: 401 });
    await expect(
      approveProposal(db, actor(mesa), p.id, true),
    ).rejects.toMatchObject({ status: 403 });
    expect(records.get(`boards/${b.id}/items/task`).status).toBe(
      "Não iniciado",
    );
  });
  it("diretoria não propõe mudanças em item alheio e chave de leitura não propõe", async () => {
    const b = board("semestre-1"),
      item = {
        ...newItem(b.id, "Alheio", b.groups[0]),
        id: "other",
        department: "Eventos",
      };
    records.set(`boards/${b.id}/items/other`, item);
    const { raw } = await credential(sports);
    const req = () =>
      new Request("https://test/api/v1/connector/proposals", {
        method: "POST",
        headers: { Authorization: `Bearer ${raw}` },
        body: JSON.stringify({
          boardId: b.id,
          itemId: "other",
          action: "update",
          payload: { name: "Mudar" },
          idempotencyKey: "another-action",
        }),
      });
    await expect(route(req(), env)).rejects.toMatchObject({ status: 403 });
    await credential(sports, ["read"]);
    await expect(route(req(), env)).rejects.toMatchObject({ status: 403 });
  });
});
