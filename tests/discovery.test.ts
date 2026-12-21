import { expect, it, vi } from "vitest";
import { DB, type Env } from "../worker/db";
import { discoveryPage } from "../worker/discovery";
import { marineBoards } from "../shared/marine";
it("consolida prazo e reunião sem inventar datas e aplica filtro de diretoria", async () => {
  const board = marineBoards("2027-01-01")[0],
    db = new DB({} as Env);
  vi.spyOn(db, "scan").mockImplementation(async (p) =>
    p === "boards"
      ? [board]
      : [
          {
            id: "dated",
            name: "Reunião",
            due: "2027-01-10",
            meetingDate: "2027-01-09",
            department: "Esportes",
          },
          { id: "no-date", name: "A confirmar" },
          { id: "deleted", name: "Excluído", deleted: true, due: "2027-01-10" },
        ],
  );
  const actor: any = { uid: "mesa", member: { role: "admin" } };
  const result = await discoveryPage(
    db,
    actor,
    new URL("https://app/calendar?department=Esportes"),
  );
  expect(result.items.map((i) => [i.kind, i.date])).toEqual([
    ["deadline", "2027-01-10"],
    ["meeting", "2027-01-09"],
  ]);
  expect(
    (
      await discoveryPage(
        db,
        actor,
        new URL("https://app/calendar?department=Produtos"),
      )
    ).items,
  ).toEqual([]);
});
it("busca páginas no servidor sem ler itens de quadros restritos", async () => {
  const boards = marineBoards("2027-01-01"),
    shared = boards[0],
    financial = boards.find((b) => b.id.endsWith("-financeiro"))!,
    sports = boards.find((b) => b.department === "Esportes")!;
  const db = new DB({} as Env);
  vi.spyOn(db, "scan").mockImplementation(async (path, _n, after) =>
    path === "boards"
      ? after === financial.id
        ? [sports]
        : after === sports.id
          ? after
            ? []
            : [shared]
          : after === shared.id
            ? [financial]
            : [shared]
      : path === `boards/${shared.id}/items`
        ? [{ id: "i", name: "Reunião geral", description: "", values: {} }]
        : [{ id: "s", name: "Reuniao esportes", description: "", values: {} }],
  );
  const actor: any = {
    uid: "sports",
    member: { role: "member", teamIds: ["dir-esportes"] },
    connector: false,
  };
  let cursor = "";
  const names: string[] = [];
  for (let n = 0; n < 5; n++) {
    const result = await discoveryPage(
      db,
      actor,
      new URL(
        "https://app/search?q=reuniao" +
          (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""),
      ),
    );
    names.push(...result.items.map((i) => i.name));
    cursor = result.next;
    if (!cursor) break;
  }
  expect(names).toEqual(["Reunião geral", "Reuniao esportes"]);
  expect(
    vi
      .mocked(db.scan)
      .mock.calls.some(([p]) => p.includes(financial.id + "/finance")),
  ).toBe(false);
});
