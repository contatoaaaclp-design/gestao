import { afterEach, expect, it, vi } from "vitest";
import { googleFixture } from "./google-fixture";
import { batchRoute } from "../worker/batch";
import { connectorProductivity } from "../worker/connector-productivity";
import { integrationHealth } from "../worker/integration-health";
import { savedViewsRoute } from "../worker/saved-views";
import { apiError } from "../worker/api-errors";
import { HttpError } from "../worker/db";
import { calendarPayload, calendarFingerprint, driveUpload } from "../worker/google";
import { itemInput } from "../shared/model";
import { minutesPdf } from "../shared/minutes-pdf";
import { openapi } from "../worker/openapi";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const req = (path: string, method = "GET", body?: object, headers: Record<string, string> = {}) => new Request(`https://farol.example.test/api/v1${path}`, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });

it("prévia do lote não grava; execução é condicionada e a repetição não gera outra atividade", async () => {
  const f = googleFixture();
  const input = { operationId: crypto.randomUUID(), items: [{ itemId: f.item.id, updatedAt: f.item.updatedAt }], patch: { priority: "Urgente" } };
  const path = `/boards/${f.board.id}/items/batch`;
  const commit = vi.spyOn(f.db, "commit");
  const preview = await (await batchRoute(req(path, "POST", input), f.db, f.actor, path))!.json() as any;
  expect(preview).toMatchObject({ applied: false, atomic: false, results: [{ state: "ready", before: { priority: "Média" }, after: { priority: "Urgente" } }] });
  expect(commit).not.toHaveBeenCalled();
  const execute = () => batchRoute(req(path, "POST", { ...input, apply: true }), f.db, f.actor, path);
  const result = await (await execute())!.json() as any;
  expect(result.results[0]).toMatchObject({ state: "applied", updatedAt: expect.any(String) });
  const count = commit.mock.calls.length;
  expect((await (await execute())!.json() as any).results[0].state).toBe("applied");
  expect(commit.mock.calls.length).toBe(count);
  expect(f.records.get(`boards/${f.board.id}/items/${f.item.id}`).priority).toBe("Urgente");
  const conflict = await (await batchRoute(req(path, "POST", { ...input, apply: true, patch: { priority: "Baixa" } }), f.db, f.actor, path))!.json() as any;
  expect(conflict.results[0]).toMatchObject({ state: "failed", status: 409 });
});

it("lote recusa versão antiga, registros gerenciados e credencial sem escrita", async () => {
  const f = googleFixture(), path = `/boards/${f.board.id}/items/batch`;
  const input = { operationId: crypto.randomUUID(), apply: true, items: [{ itemId: f.item.id, updatedAt: "old" }], patch: { status: "Feito" } };
  const commit = vi.spyOn(f.db, "commit");
  expect((await (await batchRoute(req(path, "POST", input), f.db, f.actor, path))!.json() as any).results[0].status).toBe(409);
  const actor = { ...f.actor, connector: true, scopes: ["read", "propose"], boardIds: [f.board.id] };
  await expect(batchRoute(req(path, "POST", input), f.db, actor, path)).rejects.toMatchObject({ status: 403 });
  f.records.get(`boards/${f.board.id}/items/${f.item.id}`).managedRecord = { kind: "participant", id: "protected" };
  expect((await (await batchRoute(req(path, "POST", input), f.db, f.actor, path))!.json() as any).results[0].status).toBe(404);
  expect(commit).not.toHaveBeenCalled();
});

it("lote com vários itens avança uma gravação por chamada e retoma sem repetir sucessos", async () => {
  const f = googleFixture(), path = `/boards/${f.board.id}/items/batch`;
  const second = { ...f.item, id: "second" }; f.records.set(`boards/${f.board.id}/items/second`, second);
  const input = { operationId: crypto.randomUUID(), apply: true, items: [f.item, second].map(i => ({ itemId: i.id, updatedAt: i.updatedAt })), patch: { priority: "Urgente" } };
  const first = await (await batchRoute(req(path, "POST", input), f.db, f.actor, path))!.json() as any;
  expect(first.hasMore).toBe(true); expect(first.results.map((r: any) => r.state)).toEqual(["applied", "pending"]);
  const last = await (await batchRoute(req(path, "POST", input), f.db, f.actor, path))!.json() as any;
  expect(last.hasMore).toBe(false); expect(last.results.map((r: any) => r.state)).toEqual(["applied", "applied"]);
  const activities = [...f.records.keys()].filter(key => key.includes("/activities/")); expect(activities).toHaveLength(2);
});

it("lote sinaliza Agenda pendente sem esperar por chamadas ao Google", async () => {
  const f = googleFixture(), path = `/boards/${f.board.id}/items/batch`;
  const link = { enabled: true, userId: "mesa", eventId: "existing", fingerprint: await calendarFingerprint(f.item), syncState: "synced" };
  f.records.get(`boards/${f.board.id}/items/${f.item.id}`).googleCalendar = link;
  const send = vi.fn(); vi.stubGlobal("fetch", send);
  const input = { operationId: crypto.randomUUID(), apply: true, items: [{ itemId: f.item.id, updatedAt: f.item.updatedAt }], patch: { due: "2027-09-05" } };
  const result = await (await batchRoute(req(path, "POST", input), f.db, f.actor, path))!.json() as any;
  expect(result.results[0]).toMatchObject({ state: "applied", calendarAffected: true });
  expect(f.records.get(`boards/${f.board.id}/items/${f.item.id}`).googleCalendar.syncState).toBe("pending");
  expect(send).not.toHaveBeenCalled();
});

it("documentos textuais mantêm o editor Yjs e rejeitam sobrescrita sem versão", async () => {
  const f = googleFixture(), actor = { ...f.actor, connector: true, scopes: ["read", "write"], boardIds: [f.board.id] };
  const path = `/connector/boards/${f.board.id}/documents/pauta/text`;
  const first = await (await connectorProductivity(req(path, "PUT", { title: "Pauta", text: "# Reunião\nDecidir próximo passo" }), f.db, actor, path))!.json() as any;
  expect(first.format).toBe("text");
  const read = await (await connectorProductivity(req(path), f.db, actor, path))!.json() as any;
  expect(read.text).toContain("# Reunião");
  await expect(connectorProductivity(req(path, "PUT", { title: "Pauta", text: "Novo" }), f.db, actor, path)).rejects.toMatchObject({ status: 428 });
  await expect(connectorProductivity(req(path, "PUT", { title: "Pauta", text: "Novo" }, { "If-Match": "old" }), f.db, actor, path)).rejects.toMatchObject({ status: 409 });
  const update = await (await connectorProductivity(req(path, "PUT", { title: "Pauta", text: "Decisão registrada" }, { "If-Match": first.updatedAt }), f.db, actor, path))!.json() as any;
  expect(update.text).toBe("Decisão registrada");
  expect(update.updatedAt > first.updatedAt).toBe(true);
  const noWrite = { ...actor, scopes: ["read"] };
  await expect(connectorProductivity(req(path, "PUT", { title: "Pauta", text: "Não autorizado" }), f.db, noWrite, path)).rejects.toMatchObject({ status: 403 });
});

it("busca pagina sem expor registros gerenciados; contexto mantém cursor e limite de dependências", async () => {
  const f = googleFixture(), actor = { ...f.actor, connector: true, scopes: ["read"], boardIds: [f.board.id] };
  vi.spyOn(f.db, "page").mockResolvedValue({ items: [f.item, { ...f.item, id: "private", managedRecord: { kind: "participant", id: "p" } }], nextPageToken: "next" });
  const search = `/connector/boards/${f.board.id}/search`;
  const result = await (await connectorProductivity(req(search + "?q=ata"), f.db, actor, search))!.json() as any;
  expect(result.items.map((i: any) => i.id)).toEqual([f.item.id]); expect(result.nextPageToken).toBe("next");
  vi.spyOn(f.db, "queryPage").mockResolvedValue({ items: [{ id: "c", text: "Próximo passo", createdAt: f.item.createdAt, secret: "never" }], next: "comments-next" });
  vi.spyOn(f.db, "getMany").mockResolvedValue(new Map());
  const context = `/connector/boards/${f.board.id}/items/${f.item.id}/context`;
  const info = await (await connectorProductivity(req(context), f.db, actor, context))!.json() as any;
  expect(info.comments.nextPageToken).toBe("comments-next"); expect(JSON.stringify(info)).not.toContain("never");
});

it("saúde administrativa não expõe tokens nem faz chamadas Google", async () => {
  const f = googleFixture(); f.records.set(`integrations/${f.member.id}-google`, { encrypted: "never-export-token", reconnectRequired: true });
  const send = vi.fn(); vi.stubGlobal("fetch", send);
  const data = await (await integrationHealth(req("/integrations/health"), f.db, f.actor, "/integrations/health"))!.json() as any;
  expect(data.accounts).toHaveLength(6); expect(data.liveProviderCheck).toBe(false); expect(JSON.stringify(data)).not.toContain("never-export-token"); expect(send).not.toHaveBeenCalled();
  await expect(integrationHealth(req("/integrations/health"), f.db, { ...f.actor, member: { ...f.member, role: "member" } }, "/integrations/health")).rejects.toMatchObject({ status: 403 });
});

it("visualizações pessoais não vazam para outro membro e compartilhamento exige gestão do quadro", async () => {
  const f = googleFixture();
  f.board.accessPolicy = "shared"; f.board.visibility = "team"; f.records.set(`boards/${f.board.id}`, f.board);
  const actor = { ...f.actor, uid: "other", member: { ...f.member, id: "other", role: "member" as const, department: "Produtos" } };
  const path = `/boards/${f.board.id}/saved-views`;
  f.records.set(`boards/${f.board.id}/savedViews/personal`, { id: "personal", userId: f.actor.uid, shared: false });
  f.records.set(`boards/${f.board.id}/savedViews/shared`, { id: "shared", userId: f.actor.uid, shared: true });
  const list = await (await savedViewsRoute(req(path), f.db, actor, path))!.json() as any;
  expect(list.items.map((v: any) => v.id)).toEqual(["shared"]);
  await expect(savedViewsRoute(req(path + "/personal", "PUT", {}), f.db, actor, path + "/personal")).rejects.toMatchObject({ status: 403 });
});

it("eventos com horário validam intervalo e fuso e incluem retorno à demanda", async () => {
  const { item } = googleFixture();
  const timed = { ...item, due: "", eventStartAt: "2027-02-01T10:00:00-03:00", eventEndAt: "2027-02-01T11:30:00-03:00", eventTimeZone: "America/Sao_Paulo" };
  const payload = calendarPayload(timed, "https://farol.example.test");
  expect(payload.start).toEqual({ dateTime: timed.eventStartAt, timeZone: timed.eventTimeZone }); expect(payload.description).toContain("/app?board=");
  expect(() => calendarPayload({ ...timed, eventEndAt: timed.eventStartAt })).toThrow("posterior");
  expect(itemInput.safeParse({ name: "Teste", eventTimeZone: "Not/AZone" }).success).toBe(false);
  expect(await calendarFingerprint(timed)).not.toBe(await calendarFingerprint({ ...timed, eventEndAt: "2027-02-01T12:00:00-03:00" }));
  expect(calendarPayload(item).start).toEqual({ date: item.due });
});

it("PDF de ata é determinístico em retries e exportação continua idempotente", async () => {
  const f = googleFixture();
  expect(minutesPdf("Ata", "Texto\n".repeat(120), "2027", f.item.updatedAt)).toEqual(minutesPdf("Ata", "Texto\n".repeat(120), "2027", f.item.updatedAt));
  vi.stubGlobal("fetch", f.mockFetch); await f.connect();
  const input = { confirmed: true, year: "2027", format: "pdf", operationId: crypto.randomUUID() };
  const first = await driveUpload(f.db, f.actor, f.board, f.item, input, true);
  const again = await driveUpload(f.db, f.actor, f.board, f.item, input, true);
  expect(first.fileId).toBe(again.fileId); expect(first.name).toMatch(/\.pdf$/);
});

it("erros e OpenAPI mantêm contrato de recuperação sem revelar erro interno", async () => {
  const response = apiError(new HttpError(429, "Aguarde"), "request-123");
  expect(response.headers.get("Retry-After")).toBe("600");
  expect(await response.json()).toMatchObject({ code: "RATE_LIMITED", retryable: true, requestId: "request-123" });
  expect(JSON.stringify(await apiError(new Error("never-secret")).json())).not.toContain("never-secret");
  const spec = openapi("https://farol.example.test") as any;
  expect(spec.info.version).toBe("1.4.0");
  expect(spec.paths["/connector/boards/{boardId}/items/batch"].post.responses["409"].content["application/json"].schema.properties.code).toBeDefined();
});
