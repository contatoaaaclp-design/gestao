import { expect, it, vi } from "vitest";
import {
  financeInput,
  financeTotals,
  parseReais,
  reais,
} from "../shared/finance";
import { financeRoute } from "../worker/finance";
import { DB, type Env } from "../worker/db";
import { marineBoards } from "../shared/marine";
const entry = {
  date: "2027-01-01",
  description: "Inscrição",
  direction: "entrada",
  amountCents: 123456,
  category: "Inscrições",
  event: "Copa",
  department: "Esportes",
  payment: "Pix",
  receipt: "",
};
it("calcula centavos sem erro de ponto flutuante e formata reais", () => {
  expect(parseReais("1.234,56")).toBe(123456);
  expect(parseReais("0,1")).toBe(10);
  expect(() => parseReais("1.23")).toThrow();
  expect(() => parseReais("1,234")).toThrow();
  expect(
    financeTotals([
      { ...entry, amountCents: 10, direction: "entrada" },
      { ...entry, amountCents: 20, direction: "entrada" },
      { ...entry, amountCents: 5, direction: "saida" },
    ] as any),
  ).toEqual({ income: 30, expense: 5, balance: 25 });
  expect(reais(123456)).toContain("1.234,56");
  expect(() => financeInput.parse({ ...entry, amountCents: 1.5 })).toThrow();
  expect(() => financeInput.parse({ ...entry, amountCents: -1 })).toThrow();
});
it("mantém servidor exclusivo da mesa, sem escrita por conector ou em arquivo", async () => {
  const db = new DB({} as Env),
    board = marineBoards("2027-01-01").find((b) =>
      b.id.endsWith("-financeiro"),
    )!;
  vi.spyOn(db, "get").mockResolvedValue(board);
  vi.spyOn(db, "commit").mockResolvedValue(undefined);
  const actor: any = {
    uid: "mesa",
    connector: false,
    boardIds: [board.id],
    member: { id: "mesa", role: "admin", active: true },
  };
  const path = `/boards/${board.id}/finance/entry`;
  const request = () =>
    new Request("https://app" + path, {
      method: "PUT",
      body: JSON.stringify({ ...entry, createdBy: "evil" }),
    });
  expect((await financeRoute(request(), db, actor, path))?.status).toBe(201);
  expect(vi.mocked(db.commit).mock.calls[0][0][0]).toMatchObject({
    create: true,
    data: { createdBy: "mesa", amountCents: 123456 },
  });
  await expect(
    financeRoute(request(), db, { ...actor, connector: true }, path),
  ).rejects.toMatchObject({ status: 403 });
  await expect(
    financeRoute(
      request(),
      db,
      { ...actor, member: { ...actor.member, role: "member" } },
      path,
    ),
  ).rejects.toMatchObject({ status: 403 });
  vi.mocked(db.get).mockResolvedValue({ ...board, readOnly: true });
  await expect(financeRoute(request(), db, actor, path)).rejects.toMatchObject({
    status: 403,
  });
});
