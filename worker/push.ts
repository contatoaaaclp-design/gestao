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
  if (send) {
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
      const response = await fetch(subscription.endpoint, {
        ...payload,
        body: payload.body as BodyInit,
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
      if (response.status === 404 || response.status === 410)
        await db.remove(`pushSubscriptions/${queued.userId}`);
      else if (!response.ok) state = attempts < 3 ? "pending" : "failed";
      await response.body?.cancel();
    } catch {
      state = attempts < 3 ? "pending" : "failed";
    }
  }
  await db.set(`notifications/${queued.id}`, {
    ...queued,
    pushState: state,
    pushAttempts: attempts,
  });
}
