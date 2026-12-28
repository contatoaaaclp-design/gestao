import { z } from "zod";
import { itemInput } from "./model";

export const batchPatch = itemInput.pick({ status: true, priority: true, owner: true, due: true, group: true, archived: true, values: true }).strict()
  .refine(value => Object.keys(value).length > 0, "Escolha pelo menos uma alteração.");
export const batchInput = z.object({
  operationId: z.uuid(),
  apply: z.boolean().default(false),
  items: z.array(z.object({ itemId: z.string().regex(/^[\w-]{1,180}$/), updatedAt: z.string().min(1).max(80) }).strict()).min(1).max(20),
  patch: batchPatch,
}).strict().refine(v => new Set(v.items.map(i => i.itemId)).size === v.items.length, "Não repita itens no lote.");
export type BatchInput = z.infer<typeof batchInput>;
export type BatchRow = { itemId: string; name: string; state: "ready" | "applied" | "failed" | "pending"; updatedAt?: string; before?: Record<string, unknown>; after?: Record<string, unknown>; calendarAffected?: boolean; error?: string; status?: number };
export type BatchResult = { operationId: string; applied: boolean; results: BatchRow[]; atomic: false; hasMore: boolean };
