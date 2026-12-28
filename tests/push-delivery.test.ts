import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { buildPushPayload } from "@block65/webcrypto-web-push";
import { DB, type Env } from "../worker/db";
import { flushPush, pushRoute } from "../worker/push";
import { googleFixture } from "./google-fixture";
import { marineBoards } from "../shared/marine";

vi.mock("@block65/webcrypto-web-push", () => ({ buildPushPayload: vi.fn() }));
beforeEach(() => {
  vi.mocked(buildPushPayload).mockReset().mockResolvedValue({
    method: "post", body: new Uint8Array([1]),
    headers: { authorization: "vapid t=secret-token, k=secret-key", ttl: "3600", "content-encoding": "aes128gcm", "content-length": "1", "content-type": "application/octet-stream" },
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
function setup(attempts = 0) {
  const db = new DB({ VAPID_PUBLIC_KEY: "public", VAPID_PRIVATE_KEY: "private", VAPID_SUBJECT: "mailto:test@example.test" } as Env);
  const board = marineBoards("2027-01-01").find(b => b.id === "marine-2027-atas")!;
  vi.spyOn(db, "query").mockResolvedValue([{ id: "notice", userId: "mesa", boardId: board.id, proposalId: "proposal", proposalEvent: "pending", createdAt: new Date().toISOString(), pushAttempts: attempts }]);
  vi.spyOn(db, "get").mockImplementation(async path => path === "members/mesa"
    ? { id: "mesa", active: true, role: "admin", teamIds: [] }
    : path.startsWith("boards/") ? board : path.startsWith("proposals/") ? { state: "pending" }
    : { endpoint: "https://fcm.googleapis.com/test-device", keys: { auth: "secret-auth", p256dh: "secret-device-key" } });
  const save = vi.spyOn(db, "set").mockResolvedValue(undefined);
  const remove = vi.spyOn(db, "remove").mockResolvedValue(undefined);
  return { db, save, remove };
}
it("registra rejeição 403 realista sem marcar como entregue nem expor autorização", async () => {
  const { db, save, remove } = setup();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("permission denied: invalid JWT provided", { status: 403 })));
  await flushPush(db);
  expect(save).toHaveBeenCalledWith("notifications/notice", expect.objectContaining({ pushState: "pending", pushAttempts: 1, pushLastHttpStatus: 403, pushLastResult: "retry", pushLastFailureStage: "provider", pushLastProviderError: "invalid-jwt" }));
  expect(remove).not.toHaveBeenCalled();
  expect(JSON.stringify(save.mock.calls)).not.toMatch(/secret-|invalid JWT/);
});
it("distingue erro ao montar payload de falha no transporte e não grava a mensagem", async () => {
  const { db, save } = setup();
  vi.mocked(buildPushPayload).mockRejectedValue(new DOMException("secret-private-key", "DataError"));
  const send = vi.fn(); vi.stubGlobal("fetch", send);
  await flushPush(db);
  expect(send).not.toHaveBeenCalled();
  expect(save).toHaveBeenCalledWith("notifications/notice", expect.objectContaining({ pushLastFailureStage: "payload", pushLastErrorName: "DataError", pushLastHttpStatus: null, pushState: "pending" }));
  expect(JSON.stringify(save.mock.calls)).not.toContain("secret-private-key");
});
it("mantém limite de três tentativas em falha de rede", async () => {
  const { db, save } = setup(2);
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("secret-endpoint")));
  await flushPush(db);
  expect(save).toHaveBeenCalledWith("notifications/notice", expect.objectContaining({ pushState: "failed", pushAttempts: 3, pushLastFailureStage: "request", pushLastResult: "failed", pushLastErrorName: "TypeError" }));
});
it("registra aceite 201 para a mesa sem mudar conteúdo ou TTL", async () => {
  const { db, save } = setup();
  const send = vi.fn().mockResolvedValue(new Response(null, { status: 201 })); vi.stubGlobal("fetch", send);
  await flushPush(db);
  expect(buildPushPayload).toHaveBeenCalledWith(expect.objectContaining({ data: { title: "Farol", body: "Há atualizações na sua caixa de entrada.", tag: "notice" }, options: { ttl: 3600 } }), expect.anything(), expect.anything());
  expect(save).toHaveBeenCalledWith("notifications/notice", expect.objectContaining({ pushState: "done", pushLastResult: "accepted", pushLastHttpStatus: 201, pushLastFailureStage: null }));
});
it("remove assinatura vencida em 410 e registra expiração", async () => {
  const { db, save, remove } = setup();
  vi.spyOn(db, "versioned").mockResolvedValue({ data: { endpoint: "https://fcm.googleapis.com/test-device" }, updateTime: "v1" });
  const commit = vi.spyOn(db, "commit").mockResolvedValue(undefined);
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 410 })));
  await flushPush(db);
  expect(remove).not.toHaveBeenCalled();
  expect(commit).toHaveBeenCalledWith([expect.objectContaining({ path: "pushSubscriptions/mesa", updateTime: "v1", data: expect.objectContaining({ devices: {} }) })]);
  expect(save).toHaveBeenCalledWith("notifications/notice", expect.objectContaining({ pushLastResult: "subscription-expired", pushLastHttpStatus: 410 }));
});

it("migra inscrição antiga, mantém dois aparelhos e desativa somente o escolhido", async () => {
  const f = googleFixture();
  const path = `pushSubscriptions/${f.actor.uid}`;
  const keys = { p256dh: "A".repeat(87), auth: "B".repeat(22) };
  f.records.set(path, { endpoint: "https://fcm.googleapis.com/old", keys });
  const request = (device: string, method: string, body?: object) => new Request("https://farol.example.test/api/v1/push", { method, headers: { "X-Farol-Device": device }, ...(body ? { body: JSON.stringify(body) } : {}) });
  Object.assign(f.env, { VAPID_PUBLIC_KEY: "public", VAPID_PRIVATE_KEY: "private", VAPID_SUBJECT: "mailto:test@example.test" });
  await pushRoute(request("desktop", "POST", { endpoint: "https://fcm.googleapis.com/desktop", keys }), f.db, f.actor, "/push");
  expect(Object.keys(f.records.get(path).devices)).toEqual(["legacy", "desktop"]);
  await pushRoute(request("phone", "POST", { endpoint: "https://fcm.googleapis.com/old", keys }), f.db, f.actor, "/push");
  expect(Object.keys(f.records.get(path).devices)).toEqual(["desktop", "phone"]);
  const state = await (await pushRoute(request("phone", "GET"), f.db, f.actor, "/push"))!.json() as any;
  expect(state.registeredEndpoint).toBe("https://fcm.googleapis.com/old"); expect(state.deviceCount).toBe(2);
  expect(JSON.stringify(state)).not.toContain("desktop");
  await pushRoute(request("phone", "DELETE"), f.db, f.actor, "/push");
  expect(Object.keys(f.records.get(path).devices)).toEqual(["desktop"]);
});

it("em repetição envia somente ao aparelho que falhou", async () => {
  const { db, save } = setup();
  const previous = vi.mocked(db.get).getMockImplementation()!;
  vi.mocked(db.get).mockImplementation(async path => path.startsWith("pushSubscriptions/") ? { devices: { phone: { endpoint: "https://fcm.googleapis.com/phone" }, desktop: { endpoint: "https://fcm.googleapis.com/desktop" } } } : previous(path));
  const send = vi.fn().mockImplementation(async url => new Response(null, { status: String(url).endsWith("phone") ? 201 : 503 })); vi.stubGlobal("fetch", send);
  await flushPush(db);
  const notification = save.mock.calls.at(-1)![1] as any;
  expect(notification.pushDelivery.phone).toMatchObject({ pushState: "done", pushAttempts: 1 });
  expect(notification.pushDelivery.desktop).toMatchObject({ pushState: "pending", pushAttempts: 1 });
  vi.mocked(db.query).mockResolvedValue([notification]); send.mockClear(); send.mockResolvedValue(new Response(null, { status: 201 }));
  await flushPush(db);
  expect(send).toHaveBeenCalledTimes(1); expect(String(send.mock.calls[0][0])).toContain("desktop");
  expect(save.mock.calls.at(-1)![1]).toMatchObject({ pushState: "done" });
  expect(JSON.stringify(save.mock.calls)).not.toContain("secret-token");
});

it("cliente antigo preserva aparelhos novos e respeita o limite de cinco", async () => {
  const f = googleFixture(), path = `pushSubscriptions/${f.actor.uid}`;
  Object.assign(f.env, { VAPID_PUBLIC_KEY: "public", VAPID_PRIVATE_KEY: "private", VAPID_SUBJECT: "mailto:test@example.test" });
  const keys = { p256dh: "A".repeat(87), auth: "B".repeat(22) };
  const devices = Object.fromEntries([1, 2, 3, 4, 5].map(n => [`d${n}`, { endpoint: `https://fcm.googleapis.com/device-${n}`, keys }]));
  f.records.set(path, { userId: f.actor.uid, devices });
  const request = (endpoint: string) => new Request("https://farol.example.test/api/v1/push", { method: "POST", body: JSON.stringify({ endpoint, keys }) });
  await expect(pushRoute(request("https://fcm.googleapis.com/sixth"), f.db, f.actor, "/push")).rejects.toMatchObject({ status: 409 });
  await pushRoute(request("https://fcm.googleapis.com/device-1"), f.db, f.actor, "/push");
  expect(Object.keys(f.records.get(path).devices)).toHaveLength(5);
  expect(f.records.get(path).devices.d2.endpoint).toBe("https://fcm.googleapis.com/device-2");
  const state = await (await pushRoute(new Request("https://farol.example.test/api/v1/push"), f.db, f.actor, "/push"))!.json() as any;
  expect(state.registeredEndpoint).toBe("https://fcm.googleapis.com/device-1");
});
