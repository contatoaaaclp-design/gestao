import { z } from "zod";
import type { Board, Column, Item } from "./model";
import { readLocation, locationText } from "./location";

export const optionSchema = z.object({ id: z.string().regex(/^[\w-]{1,100}$/), name: z.string().trim().min(1).max(120), color: z.string().regex(/^#[\da-fA-F]{6}$/) });
export const optionsSchema = z.array(optionSchema).max(100).superRefine((options, ctx) => {
  if (new Set(options.map(o => o.id)).size !== options.length || new Set(options.map(o => o.name)).size !== options.length)
    ctx.addIssue({ code: "custom", message: "Opções duplicadas." });
});
export function tags(value: unknown): string[] {
  if (!value) return [];
  try { const result = JSON.parse(String(value)); return Array.isArray(result) && result.every(v => typeof v === "string") ? result : []; } catch { return []; }
}
export function choices(column: Column, value: unknown): string[] {
  return column.type === "tags" ? tags(value) : value ? [String(value)] : [];
}
export function columnText(column: Column, value: unknown) {
  if (column.type === "location") return locationText(value);
  if (column.type === "tags") return tags(value).join(", ");
  if (column.type === "currency" && value !== "" && value != null) return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value));
  return String(value ?? "");
}
export function validateColumnValues(board: Board, values: Item["values"], connector = false) {
  for (const [key, value] of Object.entries(values)) {
    const column = board.columns.find(c => c.id === key);
    if (connector && !["notes", "link"].includes(key) && !column) throw Error("Coluna fora do quadro.");
    if (!column) continue; // Preserve legacy built-in values.
    if (connector && !["select", "tags", "currency", "location"].includes(column.type) && !["notes", "link"].includes(key)) throw Error("Coluna não disponível para propostas.");
    if (value === "") continue;
    if (column.type === "location" && (typeof value !== "string" || !readLocation(value))) throw Error("Localização inválida: " + column.name);
    if (column.type === "select" && (typeof value !== "string" || !column.options?.some(o => o.name === value))) throw Error("Opção inválida: " + column.name);
    if (column.type === "tags") {
      const selected = tags(value);
      if (typeof value !== "string" || JSON.stringify(selected) !== value || new Set(selected).size !== selected.length || selected.some(v => !column.options?.some(o => o.name === v))) throw Error("Etiquetas inválidas: " + column.name);
    }
    if (column.type === "currency" && (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > 1e12 || Math.abs(value * 100 - Math.round(value * 100)) > 0.001)) throw Error("Informe um valor em reais com até duas casas decimais.");
  }
}
export function currencySum(items: Item[], columnId: string) {
  return items.reduce((total, item) => total + Math.round(Number(item.values[columnId] || 0) * 100), 0) / 100;
}
export function replaceOption(column: Column, values: Item["values"], oldName: string, newName: string) {
  if (!choices(column, values[column.id]).includes(oldName)) return null;
  return { ...values, [column.id]: column.type === "tags" ? JSON.stringify(tags(values[column.id]).flatMap(v => v === oldName ? newName ? [newName] : [] : [v])) : newName };
}
export function parseColumnCsv(column: Column, cell: string) {
  // Undo csv()'s formula protection for numeric cells and known option names.
  const unescaped = cell.startsWith("'") && /^[=+@\-\t\r]/.test(cell.slice(1)) ? cell.slice(1) : cell;
  if (column.type === "select") return column.options?.some(o => o.name === cell) ? cell : unescaped;
  if (column.type === "tags") {
    if (!cell) return "[]";
    // CSV exports use JSON to preserve names containing commas.
    const parsed = tags(cell);
    if (JSON.stringify(parsed) !== cell) throw Error("Etiquetas CSV devem ser uma lista JSON.");
    return cell;
  }
  if (["number", "currency"].includes(column.type)) {
    if (!cell) return "";
    const raw = unescaped.replace(/R\$|\s/g, "");
    const value = Number(raw.includes(",") ? raw.replaceAll(".", "").replace(",", ".") : raw);
    if (!Number.isFinite(value)) throw Error("Número inválido no CSV.");
    return value;
  }
  return column.type === "checkbox" ? cell === "true" : cell;
}
