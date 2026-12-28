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
const deviceKey = (request: Request) => {
  const value = request.headers.get("X-Farol-Device");
  if (value && !/^[\w-]{1,80}$/.test(value)) throw new HttpError(400, "Aparelho inválido.");
  return value;
};
async function updateDevices(db: DB, uid: string, change: (value: any) => any) {
  const path = `pushSubscriptions/${uid}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const prior = await db.versioned<any>(path);
    const result = change(prior?.data ?? {});
    try { await db.commit([{ path, data: result, ...(prior ? { updateTime: prior.updateTime } : { create: true }) }]); return; }
    catch (error) { if (!(error instanceof HttpError) || error.status !== 409 || attempt === 2) throw error; }
  }
}
export async function pushRoute(
  request: Request,
  db: DB,
  actor: Actor,
  path: string,
) {
  if (path === "/push/diagnostics" && request.method === "GET") {
    const page = await db.queryPage<any>("notifications", [{ field: "userId", value: actor.uid }], 20, new URL(request.url).searchParams.get("cursor") ?? "");
    const boards = await db.getMany<Board>([...new Set(page.items.map(n => `boards/${n.boardId}`))]);
    return Response.json({ items: page.items.filter(n => { const board = boards.get(`boards/${n.boardId}`); return board && canAccess(board, actor.uid, actor.member.role, actor.member.teamIds); }).map(n => ({
      id: n.id, createdAt: n.createdAt, state: n.pushState ?? "not_queued", attempts: n.pushAttempts ?? null, lastResult: n.pushLastResult ?? null,
      deliveries: Object.values(n.pushDelivery ?? {}).map((d: any) => ({ state: d.pushState, attempts: d.pushAttempts, httpStatus: d.pushLastHttpStatus, lastResult: d.pushLastResult })),
    })), next: page.next }, { headers: { "Cache-Control": "no-store" } });
  }
  if (path !== "/push") return null;
  const deviceId = deviceKey(request);
  if (request.method === "GET") {
    const saved = await db.get<any>(`pushSubscriptions/${actor.uid}`);
    const selected = deviceId && saved?.devices ? saved.devices[deviceId] ?? saved.devices.legacy : saved;
    return Response.json(
      { enabled: enabled(db), publicKey: db.env.VAPID_PUBLIC_KEY ?? "",
        registeredEndpoint: selected?.endpoint ?? "", ...(deviceId ? { deviceCount: saved?.devices ? Object.keys(saved.devices).length : saved?.endpoint ? 1 : 0, preferences: saved?.preferences ?? { proposals: true, deadlines: true } } : {}) },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  if (request.method === "DELETE") {
      await updateDevices(db, actor.uid, value => {
        const devices = { ...(value.devices ?? (value.endpoint ? { legacy: { endpoint: value.endpoint, keys: value.keys, expirationTime: value.expirationTime ?? null } } : {})) };
        delete devices[deviceId && devices[deviceId] ? deviceId : "legacy"];
        return { userId: actor.uid, devices, preferences: value.preferences ?? { proposals: true, deadlines: true } };
      });
      return Response.json({ ok: true });
  }
  if (request.method === "PATCH") {
    const preferences = z.object({ proposals: z.boolean(), deadlines: z.boolean() }).strict().parse(await request.json());
    await updateDevices(db, actor.uid, value => ({ ...value, preferences }));
    return Response.json({ preferences });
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
  if (deviceId) {
    await updateDevices(db, actor.uid, value => {
      const devices = { ...(value.devices ?? (value.endpoint ? { legacy: { endpoint: value.endpoint, keys: value.keys, expirationTime: value.expirationTime ?? null } } : {})) };
      // Move the same endpoint instead of notifying it twice during migration.
      for (const [key, device] of Object.entries(devices) as [string, any][]) if (device.endpoint === subscription.endpoint) delete devices[key];
      if (!devices[deviceId] && Object.keys(devices).length >= 5) throw new HttpError(409, "Limite de cinco aparelhos. Desative um deles antes de ativar outro.");
      devices[deviceId] = { ...subscription, createdAt: now() };
      return { userId: actor.uid, devices, preferences: value.preferences ?? { proposals: true, deadlines: true } };
    });
  } else await updateDevices(db, actor.uid, value => value.devices
    ? { ...value, devices: { ...value.devices, legacy: { ...subscription, createdAt: now() } } }
    : { ...value, ...subscription, userId: actor.uid, createdAt: now() });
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
  if (subscription?.preferences && (queued.proposalId ? !subscription.preferences.proposals : !subscription.preferences.deadlines)) {
    await db.set(`notifications/${queued.id}`, { ...queued, pushState: "done", pushLastResult: "muted" }); return;
  }
  if (subscription?.devices) {
    const delivery = { ...(queued.pushDelivery ?? {}) };
    for (const [key, device] of Object.entries(subscription.devices).slice(0, 5) as [string, any][]) {
      if (delivery[key]?.pushState === "done" || delivery[key]?.pushState === "failed") continue;
      const result = await deliverPush(db, { ...queued, pushAttempts: delivery[key]?.pushAttempts ?? 0 }, member, board, device, key);
      delivery[key] = result;
      // Save each completed device before proceeding to another destination.
      await db.set(`notifications/${queued.id}`, { ...queued, pushDelivery: delivery, pushState: "pending" });
    }
    const pending = Object.values(delivery).some((v: any) => v.pushState === "pending");
    const failed = Object.values(delivery).some((v: any) => v.pushState === "failed");
    await db.set(`notifications/${queued.id}`, { ...queued, pushDelivery: delivery, pushState: pending ? "pending" : failed ? "failed" : "done" });
    return;
  }
  await deliverPush(db, queued, member, board, subscription);
}
async function deliverPush(db: DB, queued: any, member: Member | null, board: Board | null, subscription: any, deviceId?: string) {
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
        if (deviceId) await updateDevices(db, queued.userId, value => { const devices = { ...value.devices }; if (devices[deviceId]?.endpoint === subscription.endpoint) delete devices[deviceId]; return { ...value, devices }; });
        else await updateDevices(db, queued.userId, value => {
          if (value.devices) { const devices = { ...value.devices }; for (const [key, device] of Object.entries(devices) as [string, any][]) if (device.endpoint === subscription.endpoint) delete devices[key]; return { ...value, devices }; }
          return value.endpoint === subscription.endpoint ? { userId: queued.userId, devices: {}, preferences: value.preferences ?? { proposals: true, deadlines: true } } : value;
        });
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
  const deliveryResult = {
    pushState: state,
    pushAttempts: attempts,
    pushLastAttemptAt: attemptedAt,
    pushLastResult: result,
    pushLastHttpStatus: httpStatus,
    pushLastFailureStage: failureStage,
    pushLastErrorName: errorName,
    pushLastProviderError: providerError,
    pushLastProviderDate: providerDate,
  };
  if (!deviceId) await db.set(`notifications/${queued.id}`, { ...queued, ...deliveryResult });
  return deliveryResult;
}
