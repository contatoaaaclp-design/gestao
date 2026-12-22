import { z } from "zod";
import { museItemInput, type Board, type Item } from "./model";
import { validateColumnValues } from "./columns";

// Existing notes/link semantics remain; new values are scoped by board metadata.
export function museInputForBoard(board: Board, partial = false) {
  const fields: Record<string, z.ZodType> = { notes: z.string().max(10000).optional(), link: z.union([z.literal(""), z.url().refine(v => ["http:", "https:"].includes(new URL(v).protocol))]).optional() };
  for (const c of board.columns) {
    if (c.type === "location") fields[c.id] = z.string().max(10000).optional();
    if (c.type === "select" || c.type === "tags") fields[c.id] = z.string().max(10000).optional();
    if (c.type === "currency") fields[c.id] = z.union([z.literal(""), z.number().finite()]).optional();
  }
  const schema = museItemInput.extend({ values: z.object(fields).strict().optional() });
  return (partial ? schema.partial() : schema).superRefine((input, ctx) => {
    if (partial && !Object.keys(input).length) ctx.addIssue({ code: "custom", message: "Proposta vazia." });
    try { validateColumnValues(board, (input.values ?? {}) as Item["values"], true); }
    catch (e) { ctx.addIssue({ code: "custom", message: (e as Error).message }); }
  });
}
