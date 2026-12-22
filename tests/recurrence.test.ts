import { expect, it, vi } from "vitest";
import { nextOccurrence } from "../shared/recurrence";
import { generateOccurrence } from "../worker/recurrence";
import { DB, type Env } from "../worker/db";
import { marineBoards } from "../shared/marine";
it("mantém o dia âncora mensal em fevereiro e meses de 30 dias", () => {
  expect(nextOccurrence("2027-01-31", "monthly", "2027-01-31")).toBe(
    "2027-02-28",
  );
  expect(nextOccurrence("2027-02-28", "monthly", "2027-01-31")).toBe(
    "2027-03-31",
  );
  expect(nextOccurrence("2028-01-31", "monthly", "2028-01-31")).toBe(
    "2028-02-29",
  );
  expect(nextOccurrence("2027-01-01", "weekly", "2027-01-01")).toBe(
    "2027-01-08",
  );
  expect(nextOccurrence("2027-01-01", "fortnightly", "2027-01-01")).toBe(
    "2027-01-15",
  );
});
it("uma repetição do job não duplica ocorrência e avança o modelo atomicamente", async () => {
  const db = new DB({} as Env),
    board = marineBoards("2027-01-01")[0];
  board.columns.push({ id: "modalidade", name: "Modalidade", type: "select", options: [{ id: "swim", name: "Natação", color: "#176b83" }] }, { id: "etiquetas", name: "Etiquetas", type: "tags", options: [{ id: "paid", name: "Pago", color: "#287747" }] }, { id: "preco", name: "Preço", type: "currency" });
  const initial = {
    id: "t",
    name: "Rotina",
    boardId: board.id,
    department: "Mesa",
    description: "",
    priority: "Média",
    values: { modalidade: "Natação", etiquetas: '["Pago"]', preco: 12.34 },
    recurrence: {
      enabled: true,
      frequency: "weekly",
      start: "2026-01-01",
      next: "2026-01-01",
      owner: "",
      createdBy: "mesa",
    },
  };
  const records = new Map<string, any>([
    [`boards/${board.id}/templates/t`, initial],
    ["members/mesa", { id: "mesa", role: "admin", active: true }],
  ]);
  vi.spyOn(db, "get").mockImplementation(async (p) =>
    structuredClone(records.get(p) ?? null),
  );
  vi.spyOn(db, "versioned").mockImplementation(async (p) =>
    records.has(p)
      ? { data: structuredClone(records.get(p)), updateTime: "v1" }
      : null,
  );
  vi.spyOn(db, "commit").mockImplementation(async (writes) => {
    for (const w of writes) records.set(w.path, structuredClone(w.data));
  });
  await generateOccurrence(db, board, "t");
  const occurrence = [...records].find(([k]) => k.includes("/items/"))!;
  expect(occurrence[1].due).toBe("2026-01-01");
  expect(occurrence[1].values).toEqual(initial.values);
  // Simulate a restored old checkpoint with its occurrence already present.
  records.set(`boards/${board.id}/templates/t`, initial);
  await generateOccurrence(db, board, "t");
  expect([...records.keys()].filter((k) => k.includes("/items/"))).toHaveLength(
    1,
  );
  expect(records.get(`boards/${board.id}/templates/t`).recurrence.next).toBe(
    "2026-01-08",
  );
  expect(vi.mocked(db.commit).mock.calls[0][0]).toHaveLength(4);
});
