import { expect, it, vi } from "vitest";
import { claimPushInvitation, pushInvitationInterval, pushInvitationKey } from "../src/push-invitation";
import { DB, type Env } from "../worker/db";
import { type Actor } from "../worker/auth";
import { pushRoute } from "../worker/push";
function store() {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
}
const start = Date.UTC(2026, 11, 28);
it("convida na primeira abertura e conta a impressão", () => {
  const device = store();
  expect(claimPushInvitation(device, store(), start)).toBe(true);
  expect(JSON.parse(device.getItem(pushInvitationKey)!)).toEqual({ count: 1, shownAt: start });
});
it("não repete na mesma sessão, mesmo depois de sete dias", () => {
  const device = store(), session = store();
  expect(claimPushInvitation(device, session, start)).toBe(true);
  expect(claimPushInvitation(device, session, start + pushInvitationInterval)).toBe(false);
});
it("dispensa persiste no aparelho entre sessões até completar sete dias", () => {
  const device = store();
  claimPushInvitation(device, store(), start);
  expect(claimPushInvitation(device, store(), start + pushInvitationInterval - 1)).toBe(false);
  expect(claimPushInvitation(device, store(), start + pushInvitationInterval)).toBe(true);
});
it("limita a três impressões por aparelho inclusive cartões abandonados", () => {
  const device = store();
  for (let i = 0; i < 3; i++) expect(claimPushInvitation(device, store(), start + i * pushInvitationInterval)).toBe(true);
  expect(claimPushInvitation(device, store(), start + 10 * pushInvitationInterval)).toBe(false);
});
it("a troca de conta não reinicia o limite, outro aparelho tem sua escolha", () => {
  const phone = store(), computer = store();
  expect(claimPushInvitation(phone, store(), start)).toBe(true);
  expect(claimPushInvitation(phone, store(), start)).toBe(false);
  expect(claimPushInvitation(computer, store(), start)).toBe(true);
});
it("relógio atrasado não antecipa convite", () => {
  const device = store();
  claimPushInvitation(device, store(), start);
  expect(claimPushInvitation(device, store(), start - pushInvitationInterval)).toBe(false);
});
it("preferência inválida ou armazenamento bloqueado não causa insistência", () => {
  const device = store();
  for (const raw of ['{', 'null', '{"count":-1,"shownAt":0}', '{"count":0,"shownAt":"ontem"}']) {
    device.setItem(pushInvitationKey, raw);
    expect(claimPushInvitation(device, store(), start)).toBe(false);
  }
  expect(claimPushInvitation({ getItem() { throw Error("blocked"); }, setItem() {} }, store(), start)).toBe(false);
});
it("consulta de Push informa somente a inscrição do usuário autenticado, sem gravar", async () => {
  const db = new DB({ VAPID_PUBLIC_KEY: "public", VAPID_PRIVATE_KEY: "private", VAPID_SUBJECT: "mailto:test@example.test" } as Env);
  const get = vi.spyOn(db, "get").mockResolvedValue({ endpoint: "https://fcm.googleapis.com/test-device" });
  const set = vi.spyOn(db, "set");
  const actor = { uid: "person" } as Actor;
  const response = await pushRoute(new Request("https://example.test/api/v1/push"), db, actor, "/push");
  expect(response!.headers.get("Cache-Control")).toBe("no-store");
  expect(await response!.json()).toEqual({ enabled: true, publicKey: "public", registeredEndpoint: "https://fcm.googleapis.com/test-device" });
  expect(get).toHaveBeenCalledExactlyOnceWith("pushSubscriptions/person");
  expect(set).not.toHaveBeenCalled();
  get.mockResolvedValue(null);
  expect(await (await pushRoute(new Request("https://example.test/api/v1/push"), db, actor, "/push"))!.json()).toMatchObject({ registeredEndpoint: "" });
});
