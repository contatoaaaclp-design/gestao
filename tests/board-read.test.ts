import { expect, it, vi } from "vitest";
import { boardReadRoute } from "../worker/board-read";
import { DB, type Env } from "../worker/db";
import type { Actor } from "../worker/auth";
const actor: Actor = {
  uid: "ana",
  member: {
    id: "ana",
    name: "Ana",
    email: "ana@example.test",
    capacity: 0,
    active: true,
    role: "member",
    teamIds: [],
  },
  connector: false,
  scopes: [],
  boardIds: [],
};
it("abre um item por ID e pagina somente o histórico dele", async () => {
  const db = new DB({} as Env);
  const item = { id: "old-item", boardId: "board", deleted: false };
  vi.spyOn(db, "get").mockImplementation(async (path) =>
    path === "boards/board"
      ? ({ id: "board", visibility: "team", memberIds: [] } as any)
      : item,
  );
  vi.spyOn(db, "queryPage").mockResolvedValue({
    items: [{ id: "old-comment" }],
    next: "older",
  });
  const response = await boardReadRoute(
    new Request("https://app/api/v1/boards/board/items/old-item"),
    db,
    actor,
    "/boards/board/items/old-item",
  );
  expect(await response!.json()).toEqual(item);
  expect(response!.headers.get("Cache-Control")).toBe("no-store");
  const history = await boardReadRoute(
    new Request(
      "https://app/api/v1/boards/board/items/old-item/comments?cursor=cursor",
    ),
    db,
    actor,
    "/boards/board/items/old-item/comments",
  );
  expect(await history!.json()).toEqual({
    items: [{ id: "old-comment" }],
    next: "older",
  });
  expect(history!.headers.get("Cache-Control")).toBe("no-store");
  expect(db.queryPage).toHaveBeenCalledWith(
    "boards/board/comments",
    [{ field: "itemId", value: "old-item" }],
    30,
    "cursor",
  );
});
it("revalida acesso antes de consultar item ou histórico", async () => {
  const db = new DB({} as Env);
  vi.spyOn(db, "get").mockResolvedValue({
    visibility: "private",
    memberIds: [],
    teamIds: [],
  });
  vi.spyOn(db, "queryPage");
  await expect(
    boardReadRoute(
      new Request("https://app"),
      db,
      actor,
      "/boards/private/items/old/comments",
    ),
  ).rejects.toMatchObject({ status: 403 });
  expect(db.get).toHaveBeenCalledTimes(1);
  expect(db.queryPage).not.toHaveBeenCalled();
});
it("link direto devolve item na lixeira para restaurar, sem histórico", async () => {
  const db = new DB({} as Env);
  vi.spyOn(db, "get").mockImplementation(async (path) =>
    path === "boards/board"
      ? ({ visibility: "team", memberIds: [] } as any)
      : { deleted: true },
  );
  const response = await boardReadRoute(
    new Request("https://app"),
    db,
    actor,
    "/boards/board/items/removed",
  );
  expect(await response!.json()).toEqual({ deleted: true });
  await expect(
    boardReadRoute(
      new Request("https://app"),
      db,
      actor,
      "/boards/board/items/removed/comments",
    ),
  ).rejects.toMatchObject({ status: 404 });
});
it("usa data e ID como cursor estável para registros com a mesma data", async () => {
  const db = new DB({ FIREBASE_PROJECT_ID: "demo" } as Env);
  const date = "2026-12-22T12:00:00.000Z";
  const request = vi.spyOn(db, "request").mockResolvedValue(
    ["c", "b", "a"].map((id) => ({
      document: {
        name: db.name("boards/board/comments/" + id),
        fields: {
          createdAt: { stringValue: date },
          itemId: { stringValue: "task" },
        },
      },
    })),
  );
  const page = await db.queryPage(
    "boards/board/comments",
    [{ field: "itemId", value: "task" }],
    2,
  );
  expect(page.items).toHaveLength(2);
  expect(JSON.parse(atob(page.next))).toEqual({ date, id: "b" });
  await db.queryPage(
    "boards/board/comments",
    [{ field: "itemId", value: "task" }],
    2,
    page.next,
  );
  expect(
    JSON.parse(request.mock.calls[1][1]!.body as string).structuredQuery
      .startAt,
  ).toEqual({
    before: false,
    values: [
      { stringValue: date },
      { referenceValue: db.name("boards/board/comments/b") },
    ],
  });
  await expect(
    db.queryPage("boards/board/comments", [], 30, "invalid"),
  ).rejects.toMatchObject({ status: 400 });
});
