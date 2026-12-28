import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DB, HttpError, digest, type Env } from "../worker/db";
import type { Actor } from "../worker/auth";
import { approveProposal, proposeDepartmentTransfer, saveItem } from "../worker/operations";
import { route } from "../worker/index";
import { marineBoards, departmentAccounts } from "../shared/marine";
import { newItem, type Board, type Member } from "../shared/model";
import { googleFixture } from "./google-fixture";
import { googleRoute } from "../worker/google";

let records: Map<string, any>;
let db: DB;
let boards: Board[];
const env = {} as Env;
const member = (department: string): Member => {
  const account = departmentAccounts.find((a) => a.department === department)!;
  return {
    id: department.toLowerCase(), email: account.email, name: department,
    role: department === "Mesa" ? "admin" : "member", active: true, capacity: 0,
    department, teamIds: [account.teamId],
  };
};
const mesa = member("Mesa"), marketing = member("Marketing"),
  produtos = member("Produtos"), eventos = member("Eventos");
const actor = (m: Member): Actor => ({ uid: m.id, member: m, connector: false, scopes: [], boardIds: [] });
const board = () => boards.find((b) => b.id === "marine-2027-semestre-1")!;
const listing = (path: string, n = 1000) =>
  [...records.entries()]
    .filter(([k]) => k.startsWith(path + "/") && !k.slice(path.length + 1).includes("/"))
    .slice(0, n)
    .map(([, v]) => structuredClone(v));

beforeEach(() => {
  boards = marineBoards("2026-12-28T03:00:00Z");
  records = new Map(boards.map((b) => [`boards/${b.id}`, b]));
  for (const m of [mesa, marketing, produtos, eventos]) records.set(`members/${m.id}`, m);
  db = new DB(env);
  vi.spyOn(DB.prototype, "get").mockImplementation(async (p) => structuredClone(records.get(p) ?? null));
  vi.spyOn(DB.prototype, "set").mockImplementation(async (p, v) => { records.set(p, structuredClone(v)); });
  vi.spyOn(DB.prototype, "remove").mockImplementation(async (p) => { records.delete(p); });
  vi.spyOn(DB.prototype, "list").mockImplementation(async (p, n) => listing(p, n));
  vi.spyOn(DB.prototype, "page").mockImplementation(async (p, n) => ({ items: listing(p, n), nextPageToken: "" }));
  vi.spyOn(DB.prototype, "query").mockImplementation(async (p, filters = [], n) =>
    listing(p, n).filter((v) => filters.every((f) => v[f.field] === f.value)));
  vi.spyOn(DB.prototype, "versioned").mockImplementation(async (p) =>
    records.has(p) ? { data: structuredClone(records.get(p)), updateTime: "v1" } : null);
  vi.spyOn(DB.prototype, "getMany").mockImplementation(async (paths) =>
    new Map(paths.filter((p) => records.has(p)).map((p) => [p, structuredClone(records.get(p))])));
  vi.spyOn(DB.prototype, "commit").mockImplementation(async (writes) => {
    for (const w of writes)
      if (w.create && records.has(w.path)) throw new HttpError(409, "Conflito");
    for (const w of writes) records.set(w.path, structuredClone(w.data));
  });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function seedItem() {
  const b = board();
  const item = { ...newItem(b.id, "Demanda de teste", b.groups[0]), id: "task", department: "Marketing", due: "2027-01-15" };
  records.set(`boards/${b.id}/items/task`, item);
  return item;
}
async function credential(m: Member) {
  const raw = `gst_test_${m.id}`;
  const hash = await digest(raw);
  records.set(`connectorTokens/${hash}`, {
    id: hash, userId: m.id, name: "Muse de teste", scopes: ["read", "propose"],
    boardIds: boards.map((b) => b.id), expiresAt: "2099-01-01", revoked: false,
  });
  return { raw, hash };
}
async function proposeViaConnector(m: Member, payload: object, key = "transferencia-1") {
  const { raw } = await credential(m);
  return route(new Request("https://test/api/v1/connector/proposals", {
    method: "POST",
    headers: { Authorization: `Bearer ${raw}` },
    body: JSON.stringify({ boardId: board().id, itemId: "task", action: "update", payload, idempotencyKey: key }),
  }), env);
}

describe("Transferência de demanda entre diretorias", () => {
  it("origem propõe pelo conector mudando só department e destino confirma", async () => {
    seedItem();
    const response = await proposeViaConnector(marketing, { department: "Produtos" });
    expect(response.status).toBe(201);
    const p = (await response.json()) as any;
    expect(p).toMatchObject({ state: "pending", department: "Produtos" });
    expect(records.get(`boards/${board().id}/items/task`).department).toBe("Marketing");
    const result = await approveProposal(db, actor(produtos), p.id, true);
    expect(result).toMatchObject({ state: "approved" });
    expect(records.get(`boards/${board().id}/items/task`).department).toBe("Produtos");
  });

  it("proposta com department + outro campo continua bloqueada para origem e destino", async () => {
    const item = seedItem();
    await expect(proposeViaConnector(marketing, { department: "Produtos", name: "Outro nome" }))
      .rejects.toMatchObject({ status: 403 });
    const { hash } = await credential(marketing);
    records.set("proposals/mista", {
      id: "mista", userId: marketing.id, tokenId: hash, boardId: board().id, itemId: "task",
      action: "update", payload: { department: "Produtos", name: "Outro nome" },
      department: "Produtos", state: "pending", createdAt: new Date().toISOString(),
      idempotencyKey: "mista-1", sourceUpdatedAt: item.updatedAt,
      before: { department: "Marketing", name: item.name },
    });
    await expect(approveProposal(db, actor(produtos), "mista", true)).rejects.toMatchObject({ status: 403 });
    expect(records.get(`boards/${board().id}/items/task`)).toMatchObject({ department: "Marketing", name: item.name });
  });

  it("destino recusa, item fica na origem e origem é avisada", async () => {
    seedItem();
    const p = (await (await proposeViaConnector(marketing, { department: "Produtos" })).json()) as any;
    const result = await approveProposal(db, actor(produtos), p.id, false);
    expect(result).toMatchObject({ state: "rejected" });
    expect(records.get(`boards/${board().id}/items/task`).department).toBe("Marketing");
    const notice = [...records.values()].find((v) => v?.proposalEvent === "rejected");
    expect(notice).toMatchObject({ userId: marketing.id, read: false });
    expect(notice.text).toContain("continua na sua diretoria");
  });

  it("mesa confirma qualquer transferência e diretoria sem relação não confirma", async () => {
    seedItem();
    const p = (await (await proposeViaConnector(marketing, { department: "Produtos" })).json()) as any;
    await expect(approveProposal(db, actor(eventos), p.id, true)).rejects.toMatchObject({ status: 403 });
    expect(records.get(`boards/${board().id}/items/task`).department).toBe("Marketing");
    await approveProposal(db, actor(mesa), p.id, true);
    expect(records.get(`boards/${board().id}/items/task`).department).toBe("Produtos");
  });

  it("origem propõe pela tela e destino confirma; outra diretoria não propõe", async () => {
    seedItem();
    await expect(proposeDepartmentTransfer(db, actor(eventos), board(), "task", "Produtos"))
      .rejects.toMatchObject({ status: 403 });
    const p = await proposeDepartmentTransfer(db, actor(marketing), board(), "task", "Produtos");
    expect(p).toMatchObject({ state: "pending", origin: { type: "interactive" } });
    await approveProposal(db, actor(produtos), p.proposalId!, true);
    expect(records.get(`boards/${board().id}/items/task`).department).toBe("Produtos");
  });

  it("reatribuição direta continua bloqueada, com o caminho na mensagem", async () => {
    seedItem();
    await expect(saveItem(db, actor(marketing), board(), "task", { name: "Demanda de teste", department: "Produtos" }))
      .rejects.toMatchObject({ status: 403, message: expect.stringContaining("Proponha a transferência") });
    expect(records.get(`boards/${board().id}/items/task`).department).toBe("Marketing");
  });

  it("fluxo completo migra o evento de Agenda sem duplicar", async () => {
    const f = googleFixture();
    vi.stubGlobal("fetch", f.mockFetch);
    await f.connect();
    Object.assign(f.board, { id: "shared-test", accessPolicy: "shared", department: "", visibility: "team", name: "Compartilhado" });
    Object.assign(f.item, { boardId: f.board.id, owner: "", department: "Marketing", name: "Demanda de teste", due: "2027-01-15" });
    f.records.set(`boards/${f.board.id}`, f.board);
    const itemPath = `boards/${f.board.id}/items/${f.item.id}`;
    f.records.set(itemPath, structuredClone(f.item));
    for (const department of ["Marketing", "Produtos"]) {
      const account = departmentAccounts.find((a) => a.department === department)!;
      const id = department.toLowerCase();
      f.records.set(`members/${id}`, { ...account, id, name: department, teamIds: [account.teamId], active: true, capacity: 40, department, role: "member" });
      f.records.set(`integrations/${id}-google`, { ...f.records.get("integrations/mesa-google"), userId: id, email: account.email });
    }
    await googleRoute(f.request("calendar"), f.db, f.actor, `/boards/${f.board.id}/items/${f.item.id}/google/calendar`);
    const before = f.records.get(itemPath);
    expect(before.googleCalendar).toMatchObject({ actualDepartment: "Marketing", syncState: "synced" });
    expect(f.events.size).toBe(1);
    const oldEventId = before.googleCalendar.eventId;

    const hash = await digest("gst_test_marketing_agenda");
    f.records.set(`connectorTokens/${hash}`, {
      id: hash, userId: "marketing", name: "Muse de teste", scopes: ["read", "propose"],
      boardIds: [f.board.id], expiresAt: "2099-01-01", revoked: false,
    });
    f.records.set("proposals/transferencia", {
      id: "transferencia", userId: "marketing", tokenId: hash, boardId: f.board.id, itemId: f.item.id,
      action: "update", payload: { department: "Produtos" }, department: "Produtos",
      state: "pending", createdAt: new Date().toISOString(), idempotencyKey: "transferencia-agenda",
      sourceUpdatedAt: before.updatedAt, before: { department: "Marketing" },
    });
    const produtosActor: Actor = {
      uid: "produtos", connector: false, scopes: [], boardIds: [],
      member: f.records.get("members/produtos"),
    };
    await approveProposal(f.db, produtosActor, "transferencia", true);
    const after = f.records.get(itemPath);
    expect(after.department).toBe("Produtos");
    expect(after.googleCalendar).toMatchObject({ actualDepartment: "Produtos", intendedDepartment: "Produtos", syncState: "synced" });
    expect(f.events.size).toBe(1);
    expect(f.events.has(oldEventId)).toBe(false);
  });
});
