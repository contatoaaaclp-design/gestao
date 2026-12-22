import { z } from "zod";
import { statuses } from "./model";
export const automationActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("notify"), recipient: z.enum(["owner", "mesa"]), text: z.string().trim().min(1).max(500) }).strict(),
  z.object({ type: z.literal("create"), boardId: z.string().regex(/^[\w-]{1,180}$/), name: z.string().trim().min(1).max(240) }).strict(),
  z.object({ type: z.literal("status"), status: z.enum(statuses) }).strict(),
  z.object({ type: z.literal("due"), days: z.number().int().min(0).max(365) }).strict(),
]);
export const automationActionsSchema = z.array(automationActionSchema).min(1).max(3).refine(a => a.filter(s => s.type === "create").length <= 1, "Use no máximo uma criação por receita.");
export type AutomationAction = z.infer<typeof automationActionSchema>;
export const automationActionLabels = { notify:"Notificar", create:"Criar item", status:"Definir status", due:"Definir prazo" } as const;
export const automationTriggerLabels = {status:"Status alterado",created:"Item criado",overdue:"Prazo vencido"} as const;
