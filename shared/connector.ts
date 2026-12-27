import { z } from "zod";

export const credentialInput = z.object({
  name: z.string().trim().min(1).max(120),
  boardScope: z.enum(["selected", "all"]).default("selected"),
  boardIds: z.array(z.string().regex(/^[\w-]{1,180}$/)).max(100).default([]),
  scopes: z.array(z.enum(["read", "propose", "write", "archive", "delete"])).min(1).max(5),
  expiresInDays: z.union([z.literal(30), z.literal(90), z.literal(365), z.null()]).default(30),
}).superRefine((value, ctx) => {
  if (value.boardScope === "selected" && !value.boardIds.length)
    ctx.addIssue({ code: "custom", message: "Selecione os quadros ou autorize todos os quadros acessíveis." });
  if (!value.scopes.includes("read") || ((value.scopes.includes("delete") || value.scopes.includes("archive")) && !value.scopes.includes("write")))
    ctx.addIssue({ code: "custom", message: "Consulta é obrigatória; exclusão exige execução direta." });
});

export type ConnectorCredential = {
  id: string;
  userId: string;
  name: string;
  boardScope?: "selected" | "all";
  boardIds: string[];
  scopes: string[];
  expiresAt: string | null;
  revoked: boolean;
  createdAt: string;
};
export function credentialActive(token: Pick<ConnectorCredential, "revoked" | "expiresAt"> | null | undefined, time = Date.now()) {
  return !!token && !token.revoked && (token.expiresAt === null || (typeof token.expiresAt === "string" && Number.isFinite(Date.parse(token.expiresAt)) && Date.parse(token.expiresAt) > time));
}
export function credentialAllowsBoard(token: { boardScope?: "selected" | "all"; boardIds: string[] }, boardId: string) {
  return token.boardScope === "all" || token.boardIds.includes(boardId);
}
