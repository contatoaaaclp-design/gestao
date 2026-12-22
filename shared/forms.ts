import { z } from "zod";
import type { Board } from "./model";

export const fieldTypes = ["text", "textarea", "email", "tel", "number", "date", "select", "multiselect", "checkbox", "file"] as const;
export const publicFormSchema = z.object({
  title: z.string().trim().min(1).max(240),
  description: z.string().max(3000),
  confirmation: z.string().trim().min(1).max(3000),
  open: z.boolean(),
  closesAt: z.union([z.literal(""), z.iso.datetime()]),
  requireEmail: z.boolean(),
  group: z.string().min(1).max(120),
  fields: z.array(z.object({
    id: z.string().regex(/^[\w-]{1,100}$/),
    label: z.string().trim().min(1).max(120),
    help: z.string().max(500),
    required: z.boolean(),
    type: z.enum(fieldTypes),
    target: z.string().max(100),
    options: z.array(z.string().trim().min(1).max(120)).max(100),
  })).min(1).max(40),
}).superRefine((v, ctx) => {
  if (v.fields.some(f => ["website", "__proto__", "prototype", "constructor"].includes(f.id)))
    ctx.addIssue({ code: "custom", message: "Identificador de campo reservado." });
  if (new Set(v.fields.map(f => f.id)).size !== v.fields.length)
    ctx.addIssue({ code: "custom", message: "Campos duplicados." });
  if (v.fields.filter(f => f.type === "file").length > 1)
    ctx.addIssue({ code: "custom", message: "Use um campo de anexo por formulário." });
  const targets = v.fields.map(f => f.target).filter(Boolean);
  if (new Set(targets).size !== targets.length)
    ctx.addIssue({ code: "custom", message: "Mapeamento duplicado." });
  if (v.requireEmail && !v.fields.some(f => f.type === "email" && f.required))
    ctx.addIssue({ code: "custom", message: "Inclua um e-mail obrigatório." });
  for (const f of v.fields)
    if (["select", "multiselect"].includes(f.type) && !f.options.length)
      ctx.addIssue({ code: "custom", message: "Informe as opções de seleção." });
});
export type PublicForm = z.infer<typeof publicFormSchema>;
export type FormField = PublicForm["fields"][number];
export function defaultForm(board: Board): PublicForm {
  return { title: board.name, description: "Envie uma solicitação para nossa equipe.", confirmation: "Recebemos sua solicitação. Obrigado!", group: board.groups[0], open: true, closesAt: "", requireEmail: false,
    fields: [
      { id: "name", label: "Assunto", help: "", required: true, type: "text", target: "name", options: [] },
      { id: "description", label: "Descrição", help: "", required: false, type: "textarea", target: "description", options: [] },
    ] };
}
export function validateFormMapping(config: PublicForm, board: Board) {
  if (!board.groups.includes(config.group)) throw Error("Grupo inválido.");
  for (const f of config.fields) {
    if (!f.target) continue;
    if (["name", "description"].includes(f.target)) {
      if (!["text", "textarea"].includes(f.type)) throw Error("Mapeamento de texto inválido.");
    } else {
      const column = board.columns.find(c => c.id === f.target);
      const compatible: Record<string, string[]> = { text: ["text", "textarea", "email", "tel"], number: ["number"], date: ["date"], checkbox: ["checkbox"], link: ["text"], select: ["select"], tags: ["multiselect"], currency: ["number"] };
      if (!column || !compatible[column.type]?.includes(f.type)) throw Error("Coluna incompatível com o campo.");
    }
  }
}
