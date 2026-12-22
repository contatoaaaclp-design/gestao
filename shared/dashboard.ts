import { z } from "zod";
import { localDate, visibleItems, type Board, type Item } from "./model";
export const widgetKinds = { status: "Contagem por status", due: "Vencendo em 7 dias", idle: "Parados há mais de 7 dias", department: "Carga por diretoria", owner: "Carga por responsável", deadlines: "Próximos prazos", balance: "Saldo do Financeiro" } as const;
export const widgetSchema = z.object({ id: z.string().regex(/^[\w-]{1,100}$/), boardId: z.string().regex(/^[\w-]{1,180}$/), kind: z.enum(["status", "due", "idle", "department", "owner", "deadlines", "balance"]) }).strict();
export type Widget = z.infer<typeof widgetSchema>;
export const dashboardSchema = z.object({ widgets: z.array(widgetSchema).max(24) }).strict().refine(v => new Set(v.widgets.map(w => w.id)).size === v.widgets.length, "Widgets duplicados.");
export function widgetData(board: Board, rows: Item[], kind: Widget["kind"], time = new Date()) {
  const items = visibleItems(rows.filter(i => i.boardId === board.id));
  const today = localDate(time), week = localDate(new Date(time.getTime() + 7 * 86400000));
  if (kind === "due") return items.filter(i => i.status !== "Feito" && i.due && i.due >= today && i.due <= week).sort((a,b) => a.due.localeCompare(b.due));
  if (kind === "idle") return items.filter(i => i.status !== "Feito" && Date.parse(i.updatedAt) < time.getTime() - 7 * 86400000);
  if (kind === "deadlines") return items.filter(i => i.status !== "Feito" && i.due).sort((a,b) => a.due.localeCompare(b.due)).slice(0,20);
  const groups: Record<string, number> = {};
  for (const item of items.filter(i => kind === "status" || i.status !== "Feito")) {
    const label = kind === "status" ? item.status || "Sem status" : kind === "department" ? item.department || board.department || "Diretoria a definir" : item.owner || item.responsiblePerson || "Responsável a definir";
    groups[label] = (groups[label] ?? 0) + 1;
  }
  return groups;
}
