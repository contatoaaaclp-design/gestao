import { credentialInput } from "../shared/connector";
import { DB, HttpError, digest, id, now } from "./db";
import { boardAccess, interactive, type Actor } from "./auth";

export async function createCredential(db: DB, actor: Actor, body: unknown) {
  interactive(actor);
  if ((await db.get<any>("scheduler/handover"))?.active) throw new HttpError(409, "Aguarde a conclusão da troca de gestão para criar tokens.");
  const input = credentialInput.parse(actor.member.role !== "admin" && body && typeof body === "object"
    ? { expiresInDays: 365, ...body } : body);
  if (actor.member.role !== "admin" && (input.expiresInDays !== 365 || input.scopes.some(scope => ["write", "archive", "delete"].includes(scope))))
    throw new HttpError(400, "Credenciais de diretoria duram um ano e permitem leitura e propostas confirmadas pelo diretor. Selecione read/propose e 365 dias.");
  for (const boardId of input.boardScope === "selected" ? input.boardIds : []) await boardAccess(db, actor, boardId);
  const token = "gst_" + id().replaceAll("-", "") + id().replaceAll("-", "");
  const tokenId = await digest(token);
  const { expiresInDays, ...authorization } = input;
  const expiresAt = expiresInDays === null ? null : new Date(Date.now() + expiresInDays * 86400000).toISOString();
  await db.set(`connectorTokens/${tokenId}`, { ...authorization, boardIds: input.boardScope === "all" ? [] : [...new Set(input.boardIds)], scopes: [...new Set(input.scopes)], id: tokenId, userId: actor.uid, expiresAt, revoked: false, createdAt: now() });
  return { token, expiresAt, boardScope: input.boardScope, scopes: authorization.scopes };
}
