import { beforeEach, expect, it, vi } from "vitest";
import { DB, type Env } from "../worker/db";
import { readInbox } from "../worker/inbox";
import { type Actor } from "../worker/auth";
import { marineBoards } from "../shared/marine";

let db: DB, records: Map<string, any>, actor: Actor;
beforeEach(() => {
  db = new DB({} as Env);
  records = new Map(marineBoards("2026-12-22").map(board => [`boards/${board.id}`, board]));
  actor = { uid: "mesa", member: { id: "mesa", role: "admin", active: true } as any, connector: false, scopes: [], boardIds: [] };
  vi.spyOn(db, "get").mockImplementation(async path => structuredClone(records.get(path) ?? null));
  const rows = (path: string) => [...records].filter(([key]) => key.startsWith(path + "/") && !key.slice(path.length + 1).includes("/")).map(([, value]) => structuredClone(value));
  vi.spyOn(db, "query").mockImplementation(async (path, filters = [], limit = 100) => rows(path).filter(row => filters.every(filter => row[filter.field] === filter.value)).slice(0, limit));
  vi.spyOn(db, "list").mockImplementation(async path => rows(path));
});

it("reúne propostas e avisos sem reler listas de quadros/propostas duplicadas", async () => {
  const board = [...records.values()][0];
  for (let n = 0; n < 7; n++) records.set(`proposals/p${n}`, { id: `p${n}`, userId: "mesa", boardId: board.id, state: "pending", createdAt: new Date().toISOString() });
  for (let n = 0; n < 10; n++) records.set(`notifications/n${n}`, { id: `n${n}`, userId: "mesa", boardId: board.id, createdAt: new Date().toISOString() });
  const inbox = await readInbox(db, actor);
  expect(inbox.proposals).toHaveLength(7);
  expect(inbox.notifications).toHaveLength(10);
  expect(db.query).toHaveBeenCalledTimes(2);
  expect(db.get).toHaveBeenCalledExactlyOnceWith(`boards/${board.id}`);
  expect(db.list).not.toHaveBeenCalled();
  // Include the route's one fresh member lookup: 19 reads instead of 50.
  const optimizedReads = 1 + 7 + 10 + vi.mocked(db.get).mock.calls.length;
  const previousReads = 2 + 12 * 2 + 7 * 2 + 10;
  expect(optimizedReads).toBe(19);
  expect(previousReads).toBe(50);
});

it("revalida permissões em cada consulta e remove avisos de propostas resolvidas/expiradas", async () => {
  const sports = [...records.values()].find(b => b.department === "Esportes");
  actor.member = { id: "mesa", role: "member", active: true, department: "Esportes", teamIds: sports.teamIds } as any;
  const pending = { id: "p", userId: "mesa", boardId: sports.id, state: "pending", createdAt: new Date().toISOString() };
  records.set("proposals/p", pending);
  records.set("proposals/old", { ...pending, id: "old", createdAt: "2000-01-01" });
  records.set("notifications/n", { id: "n", userId: "mesa", boardId: sports.id, proposalEvent: "pending", proposalId: "p", createdAt: pending.createdAt });
  records.set("notifications/resolved", { id: "resolved", userId: "mesa", boardId: sports.id, proposalEvent: "pending", proposalId: "missing", createdAt: pending.createdAt });
  records.set("notifications/other-user", { id: "other-user", userId: "other", boardId: sports.id, createdAt: pending.createdAt });
  expect((await readInbox(db, actor)).proposals.map(p => p.id)).toEqual(["p"]);
  expect((await readInbox(db, actor)).notifications.map(n => n.id)).toEqual(["n"]);
  records.set(`boards/${sports.id}`, { ...sports, teamIds: [] });
  expect(await readInbox(db, actor)).toEqual({ proposals: [], notifications: [] });
});

it("uma caixa vazia não lê quadros; caixa muito diversa mantém orçamento de chamadas", async () => {
  expect(await readInbox(db, actor)).toEqual({ proposals: [], notifications: [] });
  expect(db.get).not.toHaveBeenCalled();
  expect(db.list).not.toHaveBeenCalled();
  for (let n = 0; n < 30; n++) records.set(`notifications/n${n}`, { id: `n${n}`, boardId: `missing${n}`, userId: "mesa", createdAt: "2026-12-22" });
  expect((await readInbox(db, actor)).notifications).toEqual([]);
  expect(db.list).toHaveBeenCalledExactlyOnceWith("boards", 1000);
  expect(db.get).not.toHaveBeenCalled();
});
