import { afterEach, expect, it, vi } from "vitest";
import { googleFixture } from "./google-fixture";
import { disconnectProvider, integrationStatus, oauthCallback, oauthStart, providerToken } from "../worker/integrations";
import { calendarPayload, googleOwner, googleRoute, scanGoogleCalendar } from "../worker/google";

afterEach(() => vi.unstubAllGlobals());
function fixture() { const f = googleFixture(); vi.stubGlobal("fetch", f.mockFetch); return f; }
it("solicita apenas identidade, Agenda e drive.file com acesso offline", async () => {
  const f = fixture(); const { auth, callback } = await f.connect();
  expect(auth.searchParams.get("scope")!.split(" ")).toEqual(["openid", "email", "https://www.googleapis.com/auth/calendar.events", "https://www.googleapis.com/auth/drive.file"]);
  expect(auth.searchParams.get("access_type")).toBe("offline"); expect(auth.searchParams.get("prompt")).toBe("consent");
  await expect(oauthCallback(f.db, "google", callback)).rejects.toMatchObject({ status: 400 });
  const stored = f.records.get("integrations/mesa-google");
  expect(stored.encrypted.split(".")).toHaveLength(5); expect(JSON.stringify(stored)).not.toContain("refresh-mock-private");
  expect(JSON.stringify(await integrationStatus(f.db, "mesa"))).not.toContain(stored.encrypted);
});
it("recusa outra conta Google e revoga a autorização recebida", async () => {
  const f = fixture(); const mock = f.mockFetch;
  vi.stubGlobal("fetch", async (u: any, i: any) => String(u).endsWith("/userinfo") ? Response.json({ email: "outra@example.test", email_verified: true }) : mock(u, i));
  await expect(f.connect()).rejects.toMatchObject({ status: 403 });
  expect(f.records.has("integrations/mesa-google")).toBe(false); expect(f.calls.at(-1)?.url).toContain("/revoke");
});
it("recusa OAuth via conector antes de ler/gravar dados", async () => {
  const f = fixture(); await expect(oauthStart(f.db, { ...f.actor, connector: true }, "google")).rejects.toMatchObject({ status: 403 }); expect(f.calls).toHaveLength(0);
});
it("renova uma vez, preserva refresh token e reutiliza o acesso vigente", async () => {
  const f = fixture(); await f.connect(); expect(await providerToken(f.db, "mesa", "google")).toBe("refreshed-mock");
  await providerToken(f.db, "mesa", "google"); expect(f.refreshes()).toBe(1);
});
it("invalid_grant marca reconexão e não repete refresh", async () => {
  const f = fixture(); await f.connect(); let attempts = 0;
  vi.stubGlobal("fetch", async () => { attempts++; return Response.json({ error: "invalid_grant" }, { status: 400 }); });
  await expect(providerToken(f.db, "mesa", "google")).rejects.toMatchObject({ status: 401 });
  await expect(providerToken(f.db, "mesa", "google")).rejects.toMatchObject({ status: 401 });
  expect(attempts).toBe(1); expect((await integrationStatus(f.db, "mesa")).google.reconnectRequired).toBe(true);
});
it("indisponibilidade temporária não apaga a conexão", async () => {
  const f = fixture(); await f.connect(); vi.stubGlobal("fetch", async () => Response.json({ error: "temporarily_unavailable" }, { status: 503 }));
  await expect(providerToken(f.db, "mesa", "google")).rejects.toMatchObject({ status: 503 }); expect(f.records.get("integrations/mesa-google").reconnectRequired).toBe(false);
});
it("desconectar revoga no Google e apaga o token", async () => {
  const f = fixture(); await f.connect(); await disconnectProvider(f.db, f.actor, "google");
  expect(f.calls.at(-1)?.url).toBe("https://oauth2.googleapis.com/revoke"); expect(f.records.has("integrations/mesa-google")).toBe(false);
});
it("não declara desconexão se a revogação falhar temporariamente", async () => {
  const f = fixture(); await f.connect(); vi.stubGlobal("fetch", async () => new Response(null, { status: 503 }));
  await expect(disconnectProvider(f.db, f.actor, "google")).rejects.toMatchObject({ status: 503 }); expect(f.records.has("integrations/mesa-google")).toBe(true);
});
it("produz evento de dia inteiro sem inventar horário", () => {
  const f = fixture(); expect(calendarPayload(f.item)).toMatchObject({ start: { date: "2027-09-04" }, end: { date: "2027-09-05" } });
  expect(() => calendarPayload({ ...f.item, due: "" })).toThrow();
});
it("Agenda cria, repete sem duplicar, atualiza e exclui pelo scanner existente", async () => {
  const f = fixture(); await f.connect(); const path = new URL(f.request("calendar").url).pathname.replace("/api/v1", "");
  await googleRoute(f.request("calendar"), f.db, f.actor, path); await googleRoute(f.request("calendar"), f.db, f.actor, path); expect(f.events.size).toBe(1);
  const itemPath = `boards/${f.board.id}/items/${f.item.id}`;
  const changed = { ...f.records.get(itemPath), name: "Ata revisada", due: "2027-09-07" };
  f.records.set(itemPath, changed); await scanGoogleCalendar(f.db, f.board, changed);
  expect([...f.events.values()][0]).toMatchObject({ summary: "Ata revisada", start: { date: "2027-09-07" } });
  const removed = { ...f.records.get(itemPath), deleted: true }; f.records.set(itemPath, removed); await scanGoogleCalendar(f.db, f.board, removed); expect(f.events.size).toBe(0);
});
it("item sem vínculo (inclusive proposta 2027) não faz consultas nem chama Google", async () => {
  const f = fixture(); const before = f.db.requestCount; await scanGoogleCalendar(f.db, f.board, f.item); expect(f.db.requestCount).toBe(before); expect(f.calls).toHaveLength(0);
});
it("erro no scanner fica visível e não volta em loop", async () => {
  const f = fixture(); const linked = { ...f.item, googleCalendar: { userId: "mesa", eventId: "mockid", enabled: true, fingerprint: "" } };
  const path = `boards/${f.board.id}/items/${f.item.id}`; f.records.set(path, linked);
  await scanGoogleCalendar(f.db, f.board, linked); const before = f.db.requestCount;
  expect(f.records.get(path).googleCalendar.error).toBeTruthy(); await scanGoogleCalendar(f.db, f.board, f.records.get(path)); expect(f.db.requestCount).toBe(before);
});
it("bloqueia exportação cruzada entre diretorias e da mesa para diretoria", () => {
  const f = fixture(); expect(() => googleOwner(f.board, { ...f.member, department: "Eventos", email: "eventos.aaaclp@gmail.com" })).toThrow();
  expect(() => googleOwner({ ...f.board, accessPolicy: "department", department: "Esportes" }, f.member)).toThrow();
});
it("Drive mantém ID e vínculo em retry e exige confirmação para pasta da gestão", async () => {
  const f = fixture(); await f.connect(); const req = () => f.request("minutes", "POST", { operationId: "00000000-0000-4000-8000-000000000001", confirmed: true, year: "2027" });
  const path = new URL(req().url).pathname.replace("/api/v1", "");
  const first = await googleRoute(req(), f.db, f.actor, path); const retry = await googleRoute(req(), f.db, f.actor, path);
  expect(await first!.json()).toEqual(await retry!.json()); expect(f.files.size).toBe(3);
  expect(f.records.get(`boards/${f.board.id}/items/${f.item.id}`).googleDrive).toHaveLength(1);
  await expect(googleRoute(f.request("minutes", "POST", { confirmed: false, year: "2026", operationId: crypto.randomUUID() }), f.db, f.actor, path)).rejects.toThrow();
  expect(f.calls.some(c => c.url.includes("permissions"))).toBe(false);
});
it("Drive deduplica após resposta perdida no upload e recusa reutilizar operação para outro conteúdo", async () => {
  const f = fixture(); await f.connect(); const operationId = crypto.randomUUID();
  const data = { operationId, name: "teste.txt", content: btoa("conteudo"), type: "text/plain" };
  const path = new URL(f.request("drive").url).pathname.replace("/api/v1", "");
  const mock = f.mockFetch; let fail = true;
  vi.stubGlobal("fetch", async (u: any, i: any) => { const response = await mock(u, i); if (String(u).includes("upload/drive") && fail) { fail = false; throw Error("resposta perdida"); } return response; });
  await expect(googleRoute(f.request("drive", "POST", data), f.db, f.actor, path)).rejects.toThrow("resposta perdida");
  await googleRoute(f.request("drive", "POST", data), f.db, f.actor, path); expect(f.files.size).toBe(2);
  await expect(googleRoute(f.request("drive", "POST", { ...data, content: btoa("outro") }), f.db, f.actor, path)).rejects.toMatchObject({ status: 409 });
});
it("novo vínculo após exclusão usa outro ID e retry conserva esse ID", async () => {
  const f = fixture(); await f.connect(); const path = new URL(f.request("calendar").url).pathname.replace("/api/v1", "");
  await googleRoute(f.request("calendar"), f.db, f.actor, path); const firstId = [...f.events.keys()][0];
  await googleRoute(f.request("calendar", "DELETE"), f.db, f.actor, path);
  await googleRoute(f.request("calendar"), f.db, f.actor, path); const newId = [...f.events.keys()][0];
  expect(newId).not.toBe(firstId); await googleRoute(f.request("calendar"), f.db, f.actor, path); expect([...f.events.keys()]).toEqual([newId]);
});
it("estado expirado é recusado antes de trocar código por token", async () => {
  const f = fixture(); const { url } = await oauthStart(f.db, f.actor, "google");
  const stored = [...f.records.entries()].find(([key]) => key.startsWith("oauthStates/"))!;
  f.records.set(stored[0], { ...stored[1], expiresAt: "2000-01-01T00:00:00Z" });
  const callback = new URL(f.env.APP_ORIGIN + "/api/v1/integrations/google/callback"); callback.searchParams.set("state", new URL(url).searchParams.get("state")!); callback.searchParams.set("code", "mock");
  await expect(oauthCallback(f.db, "google", callback)).rejects.toMatchObject({ status: 400 }); expect(f.calls).toHaveLength(0);
});
