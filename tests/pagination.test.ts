import { expect, it, vi } from "vitest";
import { subscribePages } from "../src/paged-subscription";
import { readItemLink, itemLink } from "../src/item-link";

it("completa as páginas e refaz as fronteiras após inclusão e exclusão", () => {
  type Row = { id: string };
  const listeners = new Map<
    string,
    { next: (rows: Row[]) => void; stop: ReturnType<typeof vi.fn> }
  >();
  const receive = vi.fn(),
    fail = vi.fn();
  const stop = subscribePages<Row>(
    (after, next) => {
      const off = vi.fn();
      listeners.set(after, { next, stop: off });
      return off;
    },
    receive,
    fail,
    2,
  );
  const send = (after: string, ids: string[]) =>
    listeners.get(after)!.next(ids.map((id) => ({ id })));
  send("", ["b", "c"]);
  expect(receive).toHaveBeenLastCalledWith([{ id: "b" }, { id: "c" }], false);
  send("c", ["d", "e"]);
  send("e", []);
  expect(receive).toHaveBeenLastCalledWith(
    ["b", "c", "d", "e"].map((id) => ({ id })),
    true,
  );
  const old = listeners.get("c")!;
  send("", ["a", "b"]);
  expect(old.stop).toHaveBeenCalledOnce();
  old.next([{ id: "stale" }]);
  send("b", ["c", "d"]);
  send("d", ["e"]);
  expect(receive).toHaveBeenLastCalledWith(
    ["a", "b", "c", "d", "e"].map((id) => ({ id })),
    true,
  );
  send("b", ["d", "e"]);
  send("e", []);
  expect(receive).toHaveBeenLastCalledWith(
    ["a", "b", "d", "e"].map((id) => ({ id })),
    true,
  );
  stop();
  const calls = receive.mock.calls.length;
  send("", ["stale"]);
  expect(receive).toHaveBeenCalledTimes(calls);
  expect(fail).not.toHaveBeenCalled();
});

it("não anuncia dados completos depois de uma página falhar", () => {
  let next!: (rows: { id: string }[]) => void, reject!: (error: Error) => void;
  const receive = vi.fn(),
    fail = vi.fn();
  const stop = subscribePages<{ id: string }>(
    (_, n, f) => {
      next = n;
      reject = f;
      return () => {};
    },
    receive,
    fail,
  );
  reject(new Error("sem permissão"));
  next([]);
  expect(fail).toHaveBeenCalledOnce();
  expect(receive).not.toHaveBeenCalled();
  stop();
});

it("preserva IDs em links e recusa parâmetros fora do formato", () => {
  expect(
    readItemLink(itemLink("/app", "board-1", "item-101").split("?")[1]),
  ).toEqual({ boardId: "board-1", itemId: "item-101" });
  expect(readItemLink("?board=b&item=../private")).toBeNull();
  expect(readItemLink("?board=b")).toEqual({ boardId: "b", itemId: "" });
});
