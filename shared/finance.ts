import { z } from "zod";
import{localDate}from"./model";
export const financeInput = z.object({
  linkedBoardId:z.string().regex(/^[\w-]{0,180}$/).optional(),
  linkedItemId:z.string().regex(/^[\w-]{0,180}$/).optional(),
  receivedAt: z.iso.datetime().optional(),
  date: z.iso.date(),
  description: z.string().trim().min(1).max(500),
  direction: z.enum(["entrada", "saida"]),
  amountCents: z.number().int().positive().max(100000000000),
  category: z.string().trim().min(1).max(120),
  event: z.string().trim().max(120),
  department: z.string().max(50),
  payment: z.enum(["Pix", "Transferência", "Dinheiro", "Cartão", "a confirmar"]),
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
export const snapshotInput = z.object({ asOf: z.iso.datetime(), balanceCents: z.number().int().min(-100000000000).max(100000000000) }).strict();
export type FinanceSnapshot = z.infer<typeof snapshotInput>;
export function statementBalance(snapshot: FinanceSnapshot | null, entries: FinanceEntry[]) {
  if (!snapshot) return { balance: null, note: "Último extrato a confirmar." };
  const statementDate=localDate(new Date(snapshot.asOf));
  if(entries.some(e=>e.direction==="entrada"&&e.payment==="a confirmar"&&e.date>=statementDate))return{balance:null,note:"Confirme o meio de recebimento dos lançamentos posteriores ao extrato."};
  const pix = entries.filter(e => e.direction === "entrada" && e.payment === "Pix");
  if (pix.some(e => !e.receivedAt && e.date >= statementDate)) return { balance: null, note: "Confirme o horário de recebimento dos Pix posteriores ao extrato." };
  return {balance:snapshot.balanceCents+pix.filter(e=>e.receivedAt && e.receivedAt>snapshot.asOf).reduce((total,e)=>total+e.amountCents,0),note:"Último extrato + Pix recebidos depois dele. Não é saldo em tempo real."};
}
export function parseReais(value: string) {
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(value.trim()))
    throw Error("Use reais no formato 1.234,56.");
  const normalized = value.trim().replaceAll(".", "");
  if (!/^\d+(,\d{1,2})?$/.test(normalized))
    throw Error("Informe o valor em reais, por exemplo 1.234,56.");
  const [whole, fraction = ""] = normalized.split(",");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
