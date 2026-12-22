import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { choices, currencySum, parseColumnCsv, validateColumnValues } from "../shared/columns";
import { backupSafe } from "../shared/backup";
import { museInputForBoard } from "../shared/muse";
import { newItem, type Board, type Item } from "../shared/model";
import { DB, type Env } from "../worker/db";
import { categoryRoute } from "../worker/columns";
import { saveBoard, saveItem } from "../worker/operations";
import type { Actor } from "../worker/auth";
import { restoreBackup } from "../scripts/restore";

const board: Board = { id: "copa", name: "Copa", description: "", module: "work", workspace: "Marine", visibility: "team", memberIds: [], color: "#176b83", groups: ["Inscritos", "Pagos"], columns: [
  { id: "sport", name: "Modalidade", type: "select", options: [{ id: "swim", name: "Natação", color: "#176b83" }, { id: "ball", name: "Futebol", color: "#287747" }] },
  { id: "tags", name: "Etiquetas", type: "tags", options: [{ id: "paid", name: "Pago", color: "#287747" }, { id: "shirt", name: "Camiseta", color: "#176b83" }] },
  { id: "amount", name: "Valor", type: "currency" },
], createdAt: "2026-12-01", updatedAt: "2026-12-22" };
const actor = { uid: "admin", member: { id: "admin", name: "Mesa", role: "admin", active: true }, connector: false, scopes: [], boardIds: [] } as unknown as Actor;
let records: Map<string, any>, db: DB;
beforeEach(() => {
  const item = { ...newItem(board.id, "Ana", "Inscritos"), id: "ana", values: { sport: "Natação", tags: '["Pago","Camiseta"]', amount: 0.1 } };
  records = new Map<string, any>([["boards/copa", structuredClone(board)], ["boards/copa/items/ana", item], ["boards/copa/templates/t", { ...item, id: "t", recurrence: { enabled: true } }]]);
  db = new DB({} as Env);
  vi.spyOn(db, "get").mockImplementation(async p => structuredClone(records.get(p) ?? null));
  vi.spyOn(db, "versioned").mockImplementation(async p => records.has(p) ? { data: structuredClone(records.get(p)), updateTime: "v1" } : null);
  vi.spyOn(db, "list").mockImplementation(async (p, n = 100) => [...records].filter(([key]) => key.startsWith(p + "/") && !key.slice(p.length + 1).includes("/")).slice(0, n).map(([, data]) => structuredClone(data)));
  vi.spyOn(db, "versionedPage").mockImplementation(async p => ({ items: [...records].filter(([key]) => key.startsWith(p + "/") && !key.slice(p.length + 1).includes("/")).map(([, data]) => ({ data: structuredClone(data), updateTime: "v1" })), nextPageToken: "" }));
  vi.spyOn(db, "commit").mockImplementation(async writes => { for (const w of writes) records.set(w.path, structuredClone(w.data)); });
  vi.spyOn(db, "set").mockImplementation(async (p, data) => { records.set(p, structuredClone(data)); });
});
afterEach(() => vi.restoreAllMocks());
async function mutate(column = "sport", option = "swim", input: object = {}) {
  const path = `/boards/copa/columns/${column}/options/${option}`;
  return categoryRoute(new Request("https://farol.test" + path, { method: "POST", body: JSON.stringify({ action: "rename", name: "Natação livre", confirmedItems: 1, confirmedTemplates: 1, expectedUpdatedAt: records.get("boards/copa").updatedAt, ...input }) }), db, actor, path);
}
it("cria os tipos, preserva limite de 40 colunas e valida opções e centavos", async () => {
  expect((await saveBoard(db, actor, "copa", board)).columns).toEqual(board.columns);
  await expect(saveBoard(db, actor, "copa", { ...board, columns: Array.from({ length: 41 }, (_, n) => ({ id: String(n), name: String(n), type: "currency" })) })).rejects.toThrow();
  for (const values of [{ sport: "Inválida" }, { tags: '["Outro"]' }, { amount: 1.001 }, { tags: '["Pago","Pago"]' }]) expect(() => validateColumnValues(board, values as unknown as Item["values"])).toThrow();
  await expect(saveItem(db, actor, records.get("boards/copa"), "novo", { name: "Pedido", values: { sport: "Futebol", tags: '["Pago"]', amount: 12.34 } })).resolves.toMatchObject({ values: { amount: 12.34 } });
});
it("renomeia itens e modelos, mantém outros valores e registra histórico", async () => {
  await mutate();
  expect(records.get("boards/copa/items/ana").values).toEqual({ sport: "Natação livre", tags: '["Pago","Camiseta"]', amount: 0.1 });
  expect(records.get("boards/copa/templates/t").values.sport).toBe("Natação livre");
  expect([...records].find(([p]) => p.includes("/activities/"))![1].text).toContain("Natação livre");
});
it("exclui só etiqueta confirmada e detecta contagem desatualizada", async () => {
  await expect(mutate("tags", "paid", { action: "delete", confirmedItems: 0 })).rejects.toMatchObject({ status: 409 });
  await mutate("tags", "paid", { action: "delete" });
  expect(records.get("boards/copa/items/ana").values.tags).toBe('["Camiseta"]');
  expect(records.get("boards/copa/items/ana").values.sport).toBe("Natação");
});
it("filtra/agrupa por escolhas, soma moeda por grupo em centavos e importa CSV", () => {
  const items = [{ ...newItem("copa", "A", "Inscritos"), values: { sport: "Natação", amount: 0.1 } }, { ...newItem("copa", "B", "Inscritos"), values: { sport: "Natação", amount: 0.2 } }, { ...newItem("copa", "C", "Pagos"), values: { sport: "Futebol", amount: 5 } }];
  expect(items.filter(i => choices(board.columns[0], i.values.sport).includes("Natação"))).toHaveLength(2);
  expect(currencySum(items.filter(i => i.group === "Inscritos"), "amount")).toBe(0.3);
  expect(currencySum(items, "amount")).toBe(5.3);
  expect(parseColumnCsv(board.columns[2], "R$ 1.234,56")).toBe(1234.56);
  expect(parseColumnCsv(board.columns[2], "'-12.34")).toBe(-12.34);
  expect(parseColumnCsv(board.columns[1], '["Pago","Camiseta"]')).toBe('["Pago","Camiseta"]');
});
it("Muse aceita novas colunas apenas no quadro e mantém propostas parciais", () => {
  expect(museInputForBoard(board).safeParse({ name: "Inscrição", values: { sport: "Futebol", tags: '["Pago"]', amount: 30 } }).success).toBe(true);
  expect(museInputForBoard(board, true).safeParse({ values: { amount: 12 } }).success).toBe(true);
  for (const values of [{ unknown: "x" }, { sport: "Inexistente" }, { amount: "30" }]) expect(museInputForBoard(board, true).safeParse({ values }).success).toBe(false);
});
it("restaura backup novo com valores e opções e continua aceitando backup antigo", async () => {
  const item = records.get("boards/copa/items/ana");
  records.clear();
  await restoreBackup(db, backupSafe({ version: 1, boards: [board], collections: { copa: { items: [item] } } }));
  expect(records.get("boards/copa").columns).toEqual(board.columns);
  expect(records.get("boards/copa/items/ana").values).toEqual(item.values);
  records.clear();
  await restoreBackup(db, { version: 1, boards: [{ ...board, columns: [{ id: "old", name: "Texto", type: "text" }] }], collections: {} });
  expect(records.get("boards/copa").columns[0].type).toBe("text");
});
