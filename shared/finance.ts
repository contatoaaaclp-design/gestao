import { z } from "zod";
export const financeInput = z.object({
  date: z.iso.date(),
  description: z.string().trim().min(1).max(500),
  direction: z.enum(["entrada", "saida"]),
  amountCents: z.number().int().positive().max(100000000000),
  category: z.string().trim().min(1).max(120),
  event: z.string().trim().max(120),
  department: z.string().max(50),
  payment: z.enum(["Pix", "Transferência", "Dinheiro", "Cartão"]),
  receipt: z.union([z.literal(""), z.url().startsWith("https://")]).default(""),
});
export type FinanceEntry = z.infer<typeof financeInput> & {
  id: string;
  boardId: string;
  createdAt: string;
  createdBy: string;
};
export function financeTotals(entries: FinanceEntry[]) {
  const income = entries
    .filter((e) => e.direction === "entrada")
    .reduce((sum, e) => sum + e.amountCents, 0);
  const expense = entries
    .filter((e) => e.direction === "saida")
    .reduce((sum, e) => sum + e.amountCents, 0);
  return { income, expense, balance: income - expense };
}
export const reais = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export function parseReais(value: string) {
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(value.trim()))
    throw Error("Use reais no formato 1.234,56.");
  const normalized = value.trim().replaceAll(".", "");
  if (!/^\d+(,\d{1,2})?$/.test(normalized))
    throw Error("Informe o valor em reais, por exemplo 1.234,56.");
  const [whole, fraction = ""] = normalized.split(",");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
