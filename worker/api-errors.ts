import { z } from "zod";
import { HttpError } from "./db";

const recovery: Record<number, [string, string]> = {
  400: ["INVALID_REQUEST", "Corrija os campos informados e envie novamente."],
  401: ["AUTHENTICATION_REQUIRED", "Renove a sessão ou reconecte a credencial indicada."],
  403: ["FORBIDDEN", "Confira os escopos da credencial e as permissões atuais do quadro."],
  404: ["NOT_FOUND", "Confira o identificador e o acesso ao registro."],
  409: ["CONFLICT", "Recarregue o registro e gere uma nova prévia antes de alterar."],
  413: ["PAYLOAD_TOO_LARGE", "Reduza o tamanho da solicitação."],
  428: ["VERSION_REQUIRED", "Envie If-Match com o updatedAt retornado pela consulta."],
  429: ["RATE_LIMITED", "Respeite Retry-After e aumente o intervalo entre tentativas."],
  502: ["PROVIDER_UNAVAILABLE", "Confira o estado da integração antes de repetir a operação."],
  503: ["TEMPORARILY_UNAVAILABLE", "Aguarde Retry-After antes de repetir a operação."],
};

export function apiError(error: unknown, requestId: string = crypto.randomUUID()) {
  const status = error instanceof z.ZodError ? 400 : error instanceof HttpError ? error.status : 500;
  const [code, action] = recovery[status] ?? ["INTERNAL_ERROR", "Consulte o suporte com o identificador da requisição."];
  const response = Response.json({
    error: error instanceof z.ZodError ? "Dados inválidos." : error instanceof HttpError ? error.message : "Não foi possível concluir a operação. Tente novamente.",
    code, requestId, action,
    retryable: [429, 502, 503].includes(status),
    ...(error instanceof z.ZodError ? { details: error.issues.map(i => ({ path: i.path, message: i.message })) } : {}),
  }, { status, headers: { "Cache-Control": "no-store", "X-Request-Id": requestId, "X-Content-Type-Options": "nosniff" } });
  if ([429, 503].includes(status)) response.headers.set("Retry-After", "600");
  return response;
}
