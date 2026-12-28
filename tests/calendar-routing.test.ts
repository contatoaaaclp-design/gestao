import { afterEach, expect, it, vi } from "vitest";
import { googleFixture } from "./google-fixture";
import { departmentAccounts } from "../shared/marine";
import { calendarDepartment } from "../shared/calendar";
import { googleRoute, scanGoogleCalendar } from "../worker/google";
import { approveProposal, saveItem } from "../worker/operations";
import { newItem, type Member } from "../shared/model";

afterEach(() => vi.unstubAllGlobals());
async function fixture(connected = true) {
  const f = googleFixture(); vi.stubGlobal("fetch", f.mockFetch); await f.connect();
  Object.assign(f.board, { id: "shared-test", accessPolicy: "shared", department: "", visibility: "team", name: "Compartilhado" });
  Object.assign(f.item, { boardId: f.board.id, owner: "sports", department: "Esportes", name: "Treino" });
  f.records.set(`boards/${f.board.id}`, f.board);
  const itemPath = `boards/${f.board.id}/items/${f.item.id}`;
  f.records.set(itemPath, structuredClone(f.item));
  for (const [id, department] of [["sports", "Esportes"], ["events", "Eventos"]]) {
    const account = departmentAccounts.find(a => a.department === department)!;
    f.records.set(`members/${id}`, { ...account, id, name: department, teamIds: [account.teamId], active: true, capacity: 40 });
    if (connected) f.records.set(`integrations/${id}-google`, { ...f.records.get("integrations/mesa-google"), userId: id, email: account.email });
  }
  const current = () => f.records.get(itemPath);
  const call = (method = "POST") => googleRoute(f.request("calendar", method), f.db, f.actor, `/boards/${f.board.id}/items/${f.item.id}/google/calendar`);
  return { ...f, itemPath, current, call };
}
it("quadro compartilhado usa somente a Agenda da diretoria, e atas/financeiro ficam na mesa", async () => {
  const f = await fixture(); await f.call();
  expect(f.current().googleCalendar).toMatchObject({ userId: "sports", intendedDepartment: "Esportes", actualDepartment: "Esportes", fallbackReason: "", syncState: "synced" });
  expect(f.events.size).toBe(1); expect(f.records.get("integrations/mesa-google").lastCalendarSync).toBeUndefined();
  expect(calendarDepartment({ ...f.board, id: "marine-2027-atas" }, f.item, "Esportes")).toBe("Mesa");
  expect(calendarDepartment({ ...f.board, accessPolicy: "mesa" }, f.item, "Esportes")).toBe("Mesa");
  await f.call(); expect(f.events.size).toBe(1);
});
it("demanda sem pessoa nem diretoria responsável vai para a mesa", async () => {
  const f = await fixture(); f.records.set(f.itemPath, { ...f.current(), owner: "", department: "" });
  await f.call(); expect(f.current().googleCalendar).toMatchObject({ actualDepartment: "Mesa", userId: "mesa", fallbackReason: "" }); expect(f.events.size).toBe(1);
});
it("falta de conexão da diretoria usa a mesa e exibe o motivo, depois migra sem cópia", async () => {
  const f = await fixture(false); await f.call();
  const mesaId = f.current().googleCalendar.eventId;
  expect(f.current().googleCalendar).toMatchObject({ userId: "mesa", actualDepartment: "Mesa", intendedDepartment: "Esportes", fallbackReason: expect.stringContaining("não conectada"), nextAttemptAt: expect.any(String) });
  f.records.set("integrations/sports-google", { ...f.records.get("integrations/mesa-google"), userId: "sports" });
  await f.db.patch(f.itemPath, { googleCalendar: { ...f.current().googleCalendar, nextAttemptAt: "2000-01-01T00:00:00Z" } });
  await scanGoogleCalendar(f.db, f.board, f.current());
  expect(f.current().googleCalendar).toMatchObject({ userId: "sports", actualDepartment: "Esportes", fallbackReason: "" });
  expect(f.events.size).toBe(1); expect(f.events.has(mesaId)).toBe(false);
});
it("refresh revogado na diretoria faz fallback à mesa antes de remover qualquer evento", async () => {
  const f = await fixture(); let denied = false;
  vi.stubGlobal("fetch", async (u: any, init: any) => {
    if (!denied && String(u).endsWith("/token") && (init.body as URLSearchParams).get("grant_type") === "refresh_token") {
      denied = true; return Response.json({ error: "invalid_grant" }, { status: 400 });
    }
    return f.mockFetch(u, init);
  });
  await f.call();
  expect(f.records.get("integrations/sports-google").reconnectRequired).toBe(true);
  expect(f.current().googleCalendar).toMatchObject({ actualDepartment: "Mesa", intendedDepartment: "Esportes", fallbackReason: expect.any(String) });
  expect(f.events.size).toBe(1);
});
it("mudar a pessoa migra para sua nova diretoria e remove o evento antigo antes de criar", async () => {
  const f = await fixture(); await f.call(); const oldId = f.current().googleCalendar.eventId;
  await saveItem(f.db, f.actor, f.board, f.item.id, { ...f.current(), owner: "events" });
  await scanGoogleCalendar(f.db, f.board, f.current());
  expect(f.current().googleCalendar).toMatchObject({ actualDepartment: "Eventos", userId: "events" });
  expect(f.events.size).toBe(1); expect(f.events.has(oldId)).toBe(false);
  const removal = f.calls.findIndex(c => c.method === "DELETE" && c.url.endsWith(oldId));
  const newCreate = f.calls.findIndex(c => c.method === "POST" && c.url.includes("calendar/") && JSON.parse(c.body).id === f.current().googleCalendar.eventId);
  expect(removal).toBeGreaterThan(-1); expect(newCreate).toBeGreaterThan(removal);
});
it("atribuir à própria mesa prevalece sobre a diretoria antiga do item", async () => {
  const f = await fixture(); await f.call();
  f.records.set(f.itemPath, { ...f.current(), owner: "mesa" }); await scanGoogleCalendar(f.db, f.board, f.current());
  expect(f.current().googleCalendar).toMatchObject({ actualDepartment: "Mesa", intendedDepartment: "Mesa", fallbackReason: "" }); expect(f.events.size).toBe(1);
});
it("falha ao remover o evento anterior bloqueia a criação da cópia e permite retomar", async () => {
  const f = await fixture(); await f.call(); const oldId = f.current().googleCalendar.eventId;
  f.records.set(f.itemPath, { ...f.current(), owner: "events", department: "Eventos" });
  vi.stubGlobal("fetch", async (u: any, init: any) => init?.method === "DELETE" && String(u).includes("calendar/") ? new Response(null, { status: 503 }) : f.mockFetch(u, init));
  await scanGoogleCalendar(f.db, f.board, f.current());
  expect(f.current().googleCalendar).toMatchObject({ syncState: "error", previous: { eventId: oldId }, error: expect.any(String) });
  expect([...f.events.keys()]).toEqual([oldId]);
  vi.stubGlobal("fetch", f.mockFetch); await f.call();
  expect(f.events.size).toBe(1); expect(f.events.has(oldId)).toBe(false); expect(f.current().googleCalendar.actualDepartment).toBe("Eventos");
});
it("resposta perdida depois de excluir preserva a migração e repetir não duplica", async () => {
  const f = await fixture(); await f.call(); f.records.set(f.itemPath, { ...f.current(), owner: "events", department: "Eventos" });
  let fail = true;
  vi.stubGlobal("fetch", async (u: any, init: any) => {
    const response = await f.mockFetch(u, init);
    if (fail && init?.method === "DELETE" && String(u).includes("calendar/")) { fail = false; throw Error("resposta perdida"); }
    return response;
  });
  await scanGoogleCalendar(f.db, f.board, f.current()); expect(f.events.size).toBe(0);
  expect(f.current().googleCalendar.previous).toBeTruthy();
  await f.call(); await f.call(); expect(f.events.size).toBe(1); expect(f.current().googleCalendar.previous).toBeUndefined();
});
it("resposta perdida na criação reutiliza o ID, mesmo se a atribuição mudar antes do retry", async () => {
  const f = await fixture(); let fail = true;
  vi.stubGlobal("fetch", async (u: any, init: any) => {
    const response = await f.mockFetch(u, init);
    if (fail && init?.method === "POST" && String(u).includes("calendar/")) { fail = false; throw Error("resposta perdida"); }
    return response;
  });
  await expect(f.call()).rejects.toThrow(); const oldId = f.current().googleCalendar.eventId;
  expect(f.events.has(oldId)).toBe(true);
  f.records.set(f.itemPath, { ...f.current(), owner: "events", department: "Eventos" }); await f.call();
  expect(f.events.size).toBe(1); expect(f.events.has(oldId)).toBe(false); expect(f.current().googleCalendar.actualDepartment).toBe("Eventos");
});
it("não cria evento nem oculta a falha se mesa e diretoria não tiverem conexão", async () => {
  const f = await fixture(false); f.records.delete("integrations/mesa-google");
  await expect(f.call()).rejects.toMatchObject({ status: 409 });
  expect(f.current().googleCalendar).toMatchObject({ syncState: "error", error: expect.stringContaining("indisponíveis") }); expect(f.events.size).toBe(0);
});
it("tentativa simultânea é recusada enquanto o mesmo item está sincronizando", async () => {
  const f = await fixture(); let release!: () => void, started!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; }), beginning = new Promise<void>(resolve => { started = resolve; });
  let wait = true;
  vi.stubGlobal("fetch", async (u: any, init: any) => {
    if (wait && init?.method === "PUT" && String(u).includes("calendar/")) { wait = false; started(); await gate; }
    return f.mockFetch(u, init);
  });
  const first = f.call(); await beginning;
  await expect(f.call()).rejects.toMatchObject({ status: 409 }); release(); await first;
  expect(f.events.size).toBe(1);
});
it("troca de responsável durante o envio interrompe a criação antiga e retoma na nova diretoria", async () => {
  const f = await fixture(); let release!: () => void, started!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; }), beginning = new Promise<void>(resolve => { started = resolve; });
  let wait = true;
  vi.stubGlobal("fetch", async (u: any, init: any) => {
    if (wait && init?.method === "PUT" && String(u).includes("calendar/")) { wait = false; started(); await gate; }
    return f.mockFetch(u, init);
  });
  const first = f.call(); await beginning;
  // Simulate the atomic owner + department update performed by saveItem.
  await f.db.patch(f.itemPath, { owner: "events", department: "Eventos" }); release();
  await expect(first).rejects.toMatchObject({ status: 409 }); expect(f.events.size).toBe(0);
  await scanGoogleCalendar(f.db, f.board, f.current());
  expect(f.current().googleCalendar.actualDepartment).toBe("Eventos"); expect(f.events.size).toBe(1);
});
it("concluir remove o evento; reabrir reserva outro ID e não reutiliza o excluído", async () => {
  const f = await fixture(); await f.call(); const oldId = f.current().googleCalendar.eventId;
  f.records.set(f.itemPath, { ...f.current(), status: "Feito" }); await scanGoogleCalendar(f.db, f.board, f.current()); expect(f.events.size).toBe(0);
  f.records.set(f.itemPath, { ...f.current(), status: "Em andamento" }); await scanGoogleCalendar(f.db, f.board, f.current());
  expect(f.events.size).toBe(1); expect(f.current().googleCalendar.eventId).not.toBe(oldId);
});
it("aprovar proposta com prazo já envia à Agenda da diretoria, sem alterar a decisão em falha", async () => {
  const f = await fixture();
  f.records.set("connectorTokens/test", { userId: "mesa", scopes: ["read", "propose"], expiresAt: null, revoked: false, boardScope: "all", boardIds: [] });
  f.records.set("proposals/p", { id: "p", userId: "mesa", tokenId: "test", boardId: f.board.id, department: "Esportes", itemId: "nova", action: "create", state: "pending", createdAt: new Date().toISOString(), idempotencyKey: "proposta-agenda", payload: { name: "Treino novo", owner: "sports", department: "Esportes", due: "2027-02-01" } });
  const result = await approveProposal(f.db, f.actor, "p", true);
  expect(result).toMatchObject({ state: "approved", itemId: "nova" });
  expect(f.records.get(`boards/${f.board.id}/items/nova`).googleCalendar).toMatchObject({ actualDepartment: "Esportes", syncState: "synced", automatic: true });
  expect(f.events.size).toBe(1);
});
it("Google indisponível mantém aprovação e item oficial, com erro explícito na resposta", async () => {
  const f = await fixture();
  f.records.set("connectorTokens/test", { userId: "mesa", scopes: ["read", "propose"], expiresAt: null, revoked: false, boardScope: "all", boardIds: [] });
  f.records.set("proposals/p", { id: "p", userId: "mesa", tokenId: "test", boardId: f.board.id, department: "Esportes", itemId: "nova", action: "create", state: "pending", createdAt: new Date().toISOString(), idempotencyKey: "proposta-agenda", payload: { name: "Treino novo", owner: "sports", department: "Esportes", due: "2027-02-01" } });
  vi.stubGlobal("fetch", async (u: any, init: any) => String(u).includes("calendar/") ? new Response(null, { status: 503 }) : f.mockFetch(u, init));
  expect(await approveProposal(f.db, f.actor, "p", true)).toMatchObject({ state: "approved", itemId: "nova", calendarSync: { state: "error", error: expect.any(String), nextAttemptAt: expect.any(String) } });
  expect(f.records.get("proposals/p").state).toBe("approved");
  expect(f.records.get(`boards/${f.board.id}/items/nova`)).toBeTruthy(); expect(f.events.size).toBe(0);
});
it("scanner não acrescenta consultas para vínculo estável nem antecipa verificação do fallback", async () => {
  for (const connected of [true, false]) {
    const f = await fixture(connected); await f.call(); const before = f.db.requestCount, calls = f.calls.length;
    await scanGoogleCalendar(f.db, f.board, f.current()); await scanGoogleCalendar(f.db, f.board, f.current());
    expect(f.db.requestCount).toBe(before); expect(f.calls).toHaveLength(calls);
  }
});
it("lote enfileira somente demandas autorizadas e o scanner envia com o mesmo fluxo", async () => {
  const f = await fixture();
  const path = `/boards/${f.board.id}/google/calendar/batch`;
  const request = (itemIds: string[]) => new Request(f.env.APP_ORIGIN + "/api/v1" + path, { method: "POST", body: JSON.stringify({ itemIds }) });
  const response = await googleRoute(request([f.item.id]), f.db, f.actor, path);
  expect(response!.status).toBe(202); expect(f.events.size).toBe(0);
  expect(f.current().googleCalendar).toMatchObject({ syncState: "pending", automatic: true });
  await scanGoogleCalendar(f.db, f.board, f.current()); expect(f.events.size).toBe(1);
  const actor = { ...f.actor, uid: "events", member: f.records.get("members/events") as Member };
  await expect(googleRoute(request([f.item.id]), f.db, actor, path)).rejects.toMatchObject({ status: 403 });
});
