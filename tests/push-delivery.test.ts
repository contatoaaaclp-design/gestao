import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { buildPushPayload } from "@block65/webcrypto-web-push";
import { DB, type Env } from "../worker/db";
import { flushPush } from "../worker/push";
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
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 410 })));
  await flushPush(db);
  expect(remove).toHaveBeenCalledWith("pushSubscriptions/mesa");
  expect(save).toHaveBeenCalledWith("notifications/notice", expect.objectContaining({ pushLastResult: "subscription-expired", pushLastHttpStatus: 410 }));
});
