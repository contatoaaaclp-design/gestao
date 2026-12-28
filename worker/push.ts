import { buildPushPayload } from "@block65/webcrypto-web-push";
import { z } from "zod";
import { DB, HttpError, now } from "./db";
import { type Actor } from "./auth";
import { canAccess, type Board, type Member } from "../shared/model";

export function allowedPushEndpoint(value: string) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.port &&
      !url.username &&
      !url.password &&
      (["fcm.googleapis.com", "updates.push.services.mozilla.com"].includes(
        url.hostname,
      ) ||
        url.hostname.endsWith(".push.apple.com") ||
        url.hostname.endsWith(".notify.windows.com"))
    );
  } catch {
    return false;
  }
}
const enabled = (db: DB) =>
  !!db.env.VAPID_PUBLIC_KEY &&
  !!db.env.VAPID_PRIVATE_KEY &&
  !!db.env.VAPID_SUBJECT;
export async function pushRoute(
  request: Request,
  db: DB,
  actor: Actor,
  path: string,
) {
  if (path !== "/push") return null;
  if (request.method === "GET")
    return Response.json(
      { enabled: enabled(db), publicKey: db.env.VAPID_PUBLIC_KEY ?? "",
        registeredEndpoint: (await db.get<{ endpoint: string }>(`pushSubscriptions/${actor.uid}`))?.endpoint ?? "" },
      { headers: { "Cache-Control": "no-store" } },
    );
  if (request.method === "DELETE") {
    await db.remove(`pushSubscriptions/${actor.uid}`);
    return Response.json({ ok: true });
  }
  if (request.method !== "POST")
    throw new HttpError(405, "Método não permitido.");
  if (!enabled(db))
    throw new HttpError(503, "Web Push aguarda configuração institucional.");
  const subscription = z
    .object({
      endpoint: z.string().max(3000).refine(allowedPushEndpoint),
      expirationTime: z.number().nullable().optional().default(null),
      keys: z.object({
        p256dh: z.string().regex(/^[\w-]{87}$/),
        auth: z.string().regex(/^[\w-]{22}$/),
      }),
    })
    .parse(await request.json());
  await db.set(`pushSubscriptions/${actor.uid}`, {
    ...subscription,
    userId: actor.uid,
    createdAt: now(),
  });
  return Response.json({ ok: true });
}
export async function flushPush(db: DB) {
  if (!enabled(db)) return;
  const queued = (
    await db.query<any>(
      "notifications",
      [{ field: "pushState", value: "pending" }],
      1,
    )
  )[0];
  if (!queued) return;
  const member = await db.get<Member>(`members/${queued.userId}`);
  const board = await db.get<Board>(`boards/${queued.boardId}`);
  const subscription = await db.get<any>(`pushSubscriptions/${queued.userId}`);
  let send =
    member?.active &&
    board &&
    canAccess(board, member.id, member.role, member.teamIds) &&
    subscription &&
    allowedPushEndpoint(subscription.endpoint) &&
    Date.now() - Date.parse(queued.createdAt) < 7 * 86400000;
  if (send && queued.proposalEvent === "pending")
    send =
      (await db.get<any>(`proposals/${queued.proposalId}`))?.state ===
      "pending";
  let state = "done";
  const attempts = (queued.pushAttempts ?? 0) + 1;
  let result = "skipped";
  let httpStatus: number | null = null;
  let failureStage: string | null = null;
  let errorName: string | null = null;
  let providerError: string | null = null;
  let providerDate: string | null = null;
  const attemptedAt = send ? now() : null;
  if (send) {
    let stage = "payload";
    try {
      const payload = await buildPushPayload(
        {
          data: {
            title: "Farol",
            body: "Há atualizações na sua caixa de entrada.",
            tag: queued.id,
          },
          options: { ttl: 3600 },
        },
        subscription,
        {
          publicKey: db.env.VAPID_PUBLIC_KEY,
          privateKey: db.env.VAPID_PRIVATE_KEY,
          subject: db.env.VAPID_SUBJECT,
        },
      );
      stage = "request";
      const response = await fetch(subscription.endpoint, {
        ...payload,
        body: payload.body as BodyInit,
        // Workers rejects "error" without fetch_redirect_error. Never follow
        // redirects from a Push endpoint or forward its authorization elsewhere.
        redirect: "manual",
        signal: AbortSignal.timeout(10000),
      });
      httpStatus = response.status;
      const date = response.headers.get("date");
      if (date && Number.isFinite(Date.parse(date))) providerDate = new Date(date).toISOString();
      let consumed = false;
      if (response.status === 404 || response.status === 410) {
        await db.remove(`pushSubscriptions/${queued.userId}`);
        result = "subscription-expired";
      } else if (!response.ok) {
        state = attempts < 3 ? "pending" : "failed";
        result = state === "pending" ? "retry" : "failed";
        failureStage = "provider";
        const detail = await response.text();
        consumed = true;
        providerError = /invalid.*jwt|jwt.*invalid/i.test(detail) ? "invalid-jwt"
          : /vapid.*mismatch|mismatch.*vapid/i.test(detail) ? "vapid-key-mismatch" : "rejected";
      } else result = "accepted";
      if (!consumed) await response.body?.cancel();
    } catch (error) {
      state = attempts < 3 ? "pending" : "failed";
      result = state === "pending" ? "retry" : "failed";
      failureStage = stage;
      // Never persist exception messages, which may contain JWTs or endpoints.
      const name = error instanceof Error ? error.name : "Error";
      errorName = ["DataError", "InvalidCharacterError", "TypeError", "TimeoutError", "AbortError", "NotSupportedError"].includes(name) ? name : "Error";
    }
  }
  await db.set(`notifications/${queued.id}`, {
    ...queued,
    pushState: state,
    pushAttempts: attempts,
    pushLastAttemptAt: attemptedAt,
    pushLastResult: result,
    pushLastHttpStatus: httpStatus,
    pushLastFailureStage: failureStage,
    pushLastErrorName: errorName,
    pushLastProviderError: providerError,
    pushLastProviderDate: providerDate,
  });
}
