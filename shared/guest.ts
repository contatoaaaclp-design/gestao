import { z } from "zod";
import { statuses, type Board } from "./model";
export const guestInput = z.object({
  name: z.string().trim().min(1).max(120),
  expiresAt: z.iso.datetime(),
  columns: z.array(z.string().max(100)).min(1).max(20),
  status: z.union([z.literal(""), z.enum(statuses)]).default(""),
  group: z.string().max(120).default(""),
  itemIds: z.array(z.string().regex(/^[\w-]{1,180}$/)).max(100).default([]),
}).strict();
export type GuestView = z.infer<typeof guestInput> & { id: string; boardId: string; createdBy: string; createdAt: string; revoked: boolean; lastAccessAt: string };
export function guestColumns(board: Board) {
  return [{id:"name",name:"Item"},{id:"status",name:"Status"},{id:"priority",name:"Prioridade"},{id:"start",name:"Início"},{id:"due",name:"Prazo"},{id:"department",name:"Diretoria"},{id:"responsiblePerson",name:"Responsável"}, ...board.columns.filter(c => ["text","number","currency","date","checkbox","select","tags","location"].includes(c.type))];
}
