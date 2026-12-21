import { describe, it, expect, vi, beforeEach } from "vitest";
import { DB, HttpError, type Env } from "../worker/db";
import { boardAccess, type Actor } from "../worker/auth";
import {
  approveProposal,
  saveItem,
  saveBoard,
  processAutomationEvent,
} from "../worker/operations";
import { newItem, type Board, type Member } from "../shared/model";
const member: Member = {
  id: "ana",
  email: "ana@empresa.test",
  name: "Ana",
  active: true,
  capacity: 40,
  role: "member",
};
const actor: Actor = {
  uid: "ana",
  member,
  connector: false,
  boardIds: [],
  scopes: [],
};
const board: Board = {
  id: "board",
  name: "Projeto",
  description: "",
  module: "work",
  color: "#7464ed",
  workspace: "Equipe",
  visibility: "private",
  memberIds: ["ana"],
  groups: ["Novos"],
  columns: [],
  createdAt: "2026-12-01",
  updatedAt: "2026-12-01",
};
const env = {} as Env;
let records: Map<string, any>;
let db: DB;
beforeEach(() => {
  records = new Map<string, any>([
    ["boards/board", structuredClone(board)],
    ["members/ana", structuredClone(member)],
  ]);
  db = new DB(env);
  vi.spyOn(db, "remove").mockImplementation(async (path) => {
    records.delete(path);
  });
  vi.spyOn(db, "get").mockImplementation(async (p) =>
    structuredClone(records.get(p) ?? null),
  );
  vi.spyOn(db, "list").mockImplementation(async (p, n = 200) =>
    [...records.entries()]
      .filter(
        ([k]) => k.startsWith(p + "/") && !k.slice(p.length + 1).includes("/"),
      )
      .slice(0, n)
      .map(([, v]) => structuredClone(v)),
  );
  vi.spyOn(db, "set").mockImplementation(async (p, v) => {
    records.set(p, structuredClone(v));
  });
  vi.spyOn(db, "versioned").mockImplementation(async (p) =>
    records.has(p)
      ? { data: structuredClone(records.get(p)), updateTime: "v1" }
      : null,
  );
  vi.spyOn(db, "commit").mockImplementation(async (writes) => {
    for (const w of writes)
      if (w.create && records.has(w.path)) throw new HttpError(409, "Conflito");
    for (const w of writes) records.set(w.path, structuredClone(w.data));
  });
});
describe("autorização do servidor", () => {
  it("recusa uma edição baseada em versão antiga", async () => {
    records.set("boards/board/items/a", {
      ...newItem("board", "Atual", "Novos"),
      id: "a",
      updatedAt: "nova-versao",
    });
    await expect(
      saveItem(
        db,
        actor,
        board,
        "a",
        { name: "Sobrescrever" },
        true,
        "versao-antiga",
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect(records.get("boards/board/items/a").name).toBe("Atual");
  });
  it("nega outro membro mesmo conhecendo o ID do quadro", async () => {
    await expect(
      boardAccess(
        db,
        { ...actor, uid: "bruno", member: { ...member, id: "bruno" } },
        "board",
      ),
    ).rejects.toMatchObject({ status: 403 });
  });
  it("limita o conector aos quadros selecionados, inclusive para administradores", async () => {
    await expect(
      boardAccess(
        db,
        {
          ...actor,
          connector: true,
          member: { ...member, role: "admin" },
          boardIds: [],
        },
        "board",
      ),
    ).rejects.toMatchObject({ status: 403 });
  });
  it("impede um membro de ampliar as permissões do quadro", async () => {
    await expect(
      saveBoard(db, actor, "board", { ...board, visibility: "team" }),
    ).rejects.toMatchObject({ status: 403 });
  });
  it("ignora campos de autoria e timestamps fornecidos pelo cliente", async () => {
    const item = await saveItem(db, actor, board, "t1", {
      ...newItem("evil", "Tarefa", "Novos"),
      createdAt: "1999-01-01",
      boardId: "evil",
    });
    expect(item.boardId).toBe("board");
    expect(item.createdAt).not.toBe("1999-01-01");
    expect(
      [...records.values()].find((v) => v.itemId === "t1" && v.author)?.author,
    ).toBe("Ana");
  });
  it("recusa dependências circulares antes de persistir", async () => {
    records.set("boards/board/items/a", {
      ...newItem("board", "A", "Novos"),
      id: "a",
      dependencies: ["b"],
    });
    records.set("boards/board/items/b", {
      ...newItem("board", "B", "Novos"),
      id: "b",
    });
    await expect(
      saveItem(db, actor, board, "b", { name: "B", dependencies: ["a"] }),
    ).rejects.toMatchObject({ status: 400 });
  });
});
describe("fila de automações", () => {
  it("persiste o gatilho junto com a tarefa e executa sem duplicação", async () => {
    records.set("boards/board/automations/rule", {
      id: "rule",
      boardId: "board",
      name: "Avisar",
      trigger: "created",
      condition: "",
      action: "notify",
      value: "Nova tarefa",
      enabled: true,
    });
    await saveItem(db, actor, board, "task", { name: "Tarefa", owner: "ana" });
    expect(
      [...records.keys()].filter((k) => k.startsWith("notifications/")),
    ).toHaveLength(0);
    expect(
      [...records.keys()].filter((k) => k.startsWith("automationEvents/")),
    ).toHaveLength(1);
    await processAutomationEvent(db);
    await processAutomationEvent(db);
    expect(
      [...records.keys()].filter((k) => k.startsWith("notifications/")),
    ).toHaveLength(1);
    expect(
      [...records.keys()].filter((k) => k.startsWith("automationEvents/")),
    ).toHaveLength(0);
  });
  it("não sobrescreve uma edição posterior ao gatilho", async () => {
    records.set("boards/board/automations/rule", {
      id: "rule",
      boardId: "board",
      name: "Mover",
      trigger: "created",
      condition: "",
      action: "status",
      value: "Em andamento",
      enabled: true,
    });
    const item = await saveItem(db, actor, board, "task", { name: "Tarefa" });
    records.set("boards/board/items/task", {
      ...item,
      status: "Bloqueado",
      updatedAt: "nova-versao",
    });
    await processAutomationEvent(db);
    expect(records.get("boards/board/items/task").status).toBe("Bloqueado");
    expect([...records.values()].some((r) => r.state === "skipped")).toBe(true);
  });
});
describe("confirmação de propostas Muse", () => {
  function pending() {
    records.set("connectorTokens/token", {
      userId: "ana",
      boardIds: ["board"],
      scopes: ["read", "propose"],
      revoked: false,
      expiresAt: "2099-01-01",
    });
    records.set("proposals/p", {
      id: "p",
      userId: "ana",
      boardId: "board",
      itemId: "muse-task",
      action: "create",
      payload: { name: "Criada pelo Muse" },
      state: "pending",
      tokenId: "token",
      createdAt: new Date().toISOString(),
      idempotencyKey: "test-key",
    });
  }
  it("somente executa após confirmação e não duplica numa segunda aprovação", async () => {
    pending();
    expect(records.has("boards/board/items/muse-task")).toBe(false);
    await approveProposal(db, actor, "p", true);
    await approveProposal(db, actor, "p", true);
    expect(records.get("proposals/p").state).toBe("approved");
    expect(
      [...records.keys()].filter((k) => k.startsWith("boards/board/items/")),
    ).toHaveLength(1);
  });
  it("recusa aprovação de outro usuário", async () => {
    pending();
    await expect(
      approveProposal(db, { ...actor, uid: "bruno" }, "p", true),
    ).rejects.toMatchObject({ status: 404 });
  });
  it("uma proposta de notas preserva os demais valores do item",async()=>{
    pending();
    records.set("boards/board/items/muse-task",{...newItem("board","Existente","Novos"),id:"muse-task",values:{notes:"Antes",link:"https://drive.google.com/file/d/test/view",numero:5}});
    records.set("proposals/p",{...records.get("proposals/p"),action:"update",payload:{values:{notes:"Depois"}}});
    await approveProposal(db,actor,"p",true);
    expect(records.get("boards/board/items/muse-task").values).toEqual({notes:"Depois",link:"https://drive.google.com/file/d/test/view",numero:5});
  });
  it("não executa proposta de credencial revogada", async () => {
    pending();
    records.set("connectorTokens/token", {
      revoked: true,
      expiresAt: "2099-01-01",
    });
    await expect(approveProposal(db, actor, "p", true)).rejects.toMatchObject({
      status: 403,
    });
    expect(records.has("boards/board/items/muse-task")).toBe(false);
  });
  it("rejeita sem criar itens", async () => {
    pending();
    await approveProposal(db, actor, "p", false);
    expect(records.get("proposals/p").state).toBe("rejected");
    expect(records.get("proposals/p").reviewedBy).toBe("ana");
    expect(records.get("proposals/p").reviewedAt).toBeTruthy();
    expect(records.has("boards/board/items/muse-task")).toBe(false);
  });
});
