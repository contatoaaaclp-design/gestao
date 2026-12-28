import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { authenticate, boardAccess, type Actor } from "../worker/auth";
import { createCredential } from "../worker/credentials";
import { route } from "../worker/index";
import { credentialActive } from "../shared/connector";
import { newItem, type Board, type Member } from "../shared/model";
import { DB, HttpError, digest, type Env } from "../worker/db";
import { openapi } from "../worker/openapi";
import { approveProposal } from "../worker/operations";
import { emptyOverview, overviewContribution } from "../shared/connector-overview";
import { clearConnectorCache } from "../worker/connector-cache";

vi.mock("jose", async importOriginal => ({
  ...await importOriginal<typeof import("jose")>(),
  jwtVerify: vi.fn(async () => ({ payload: { sub: "mesa", email_verified: true } })),
}));

const board: Board = { id: "esportes", name: "Esportes", description: "", module: "work", color: "#176b83", workspace: "Marine", groups: ["Novos"], columns: [], visibility: "private", memberIds: [], teamIds: ["esportes"], accessPolicy: "department", department: "Esportes", createdAt: "2026-12-01", updatedAt: "2026-12-01" };
const member: Member = { id: "mesa", name: "Mesa", email: "mesa@example.test", role: "admin", active: true, capacity: 40 };
const session: Actor = { uid: member.id, member, connector: false, scopes: [], boardIds: [] };
const secret = "gst_test-token";
let tokenId: string, records: Map<string, any>, db: DB;
const env = { APP_ORIGIN: "https://farol.test" } as Env;
beforeEach(async () => {
  clearConnectorCache();
  tokenId = await digest(secret);
  records = new Map<string, any>([["boards/esportes", structuredClone(board)], ["members/mesa", structuredClone(member)], [`connectorTokens/${tokenId}`, { id: tokenId, name: "Muse", userId: "mesa", scopes: ["read", "propose", "write", "delete"], boardScope: "all", boardIds: [], expiresAt: null, revoked: false }]]);
  db = new DB(env);
  vi.spyOn(DB.prototype, "get").mockImplementation(async p => structuredClone(records.get(p) ?? null));
  vi.spyOn(DB.prototype, "set").mockImplementation(async (p, value) => { records.set(p, structuredClone(value)); });
  vi.spyOn(DB.prototype, "versioned").mockImplementation(async p => records.has(p) ? { data: structuredClone(records.get(p)), updateTime: "v1" } : null);
  vi.spyOn(DB.prototype, "commit").mockImplementation(async writes => { for (const w of writes) records.set(w.path, structuredClone(w.data)); });
  vi.spyOn(DB.prototype, "remove").mockImplementation(async p => { records.delete(p); });
  vi.spyOn(DB.prototype, "removeWithAudit").mockImplementation(async (p, a, value) => { records.delete(p); records.set(a, structuredClone(value)); });
  const rows = (p: string) => [...records].filter(([key]) => key.startsWith(p + "/") && !key.slice(p.length + 1).includes("/")).map(([, value]) => structuredClone(value));
  vi.spyOn(DB.prototype, "page").mockImplementation(async p => ({ items: rows(p), nextPageToken: "" }));
  vi.spyOn(DB.prototype, "list").mockImplementation(async (p, n = 100) => rows(p).slice(0, n));
  vi.spyOn(DB.prototype, "query").mockImplementation(async (p, filters = []) => rows(p).filter(row => filters.every(f => row[f.field] === f.value)));
  vi.spyOn(DB.prototype, "scan").mockImplementation(async (p, n, after = "", filters = []) => rows(p).filter(row => row.id > after && filters.every(f => row[f.field] === f.value)).sort((a, b) => a.id.localeCompare(b.id)).slice(0, n));
  vi.spyOn(DB.prototype, "queryVersions").mockImplementation(async (p, filters = [], n = 100) => rows(p).filter(row => filters.every(f => row[f.field] === f.value)).slice(0, n).map(data => ({data, updateTime:"v1"})));
  vi.spyOn(DB.prototype, "getMany").mockImplementation(async paths => new Map(paths.filter(p => records.has(p)).map(p => [p, structuredClone(records.get(p))])));
});
afterEach(() => vi.restoreAllMocks());
function request(path: string, method = "GET", input?: object) {
  return new Request("https://farol.test/api/v1" + path, { method, headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" }, ...(input ? { body: JSON.stringify(input) } : {}) });
}
it("lista propostas de outras credenciais da diretoria, pagina e calcula expiração sem gravar", async () => {
  records.set("members/mesa", { ...member, role: "member", department: "Esportes", teamIds: ["esportes"] });
  const base = { boardId: board.id, userId: "outro-diretor", tokenId: "outro-token", credentialName: "Muse externo", action: "create", itemId: "destino", payload: { name: "Treino", department: "Esportes" }, state: "pending", createdAt: new Date().toISOString(), idempotencyKey: "outro-muse" };
  records.set("proposals/a", { ...base, id: "a" });
  records.set("proposals/b", { ...base, id: "b", createdAt: new Date(Date.now() - 8 * 86400000).toISOString() });
  records.set("proposals/c", { ...base, id: "c", department: "Eventos", payload: { name: "Privado", department: "Eventos" } });
  const result = await (await call("/connector/proposals?boardId=esportes")).json() as any;
  expect(result.proposals).toHaveLength(1);
  expect(result.proposals[0]).toMatchObject({ id: "a", state: "pending", ageSeconds: expect.any(Number), expiresAt: expect.any(String), origin: { name: "Muse externo" }, idempotencyKey: "outro-muse" });
  expect(JSON.stringify(result)).not.toMatch(/outro-token|outro-diretor|Privado/);
  const expired = await (await call("/connector/proposals?boardId=esportes&state=expired")).json() as any;
  expect(expired.proposals.map((p: any) => p.id)).toEqual(["b"]);
  expect(db.commit).not.toHaveBeenCalled();
  await expect(call("/connector/proposals?boardId=financeiro")).rejects.toMatchObject({ status: 403 });
});

it("resolve nome do responsável, limita pessoas a id/nome e não exporta fichas operacionais", async () => {
  records.set("boards/esportes/items/treino", { ...newItem(board.id, "Treino", "Novos"), id: "treino", owner: "mesa" });
  records.set("boards/esportes/items/ficha", { ...newItem(board.id, "Nome particular", "Novos"), id: "ficha", managedRecord: { kind: "participant", id: "particular" } });
  const people = await (await call("/connector/boards/esportes/people")).json() as any;
  expect(people.people).toEqual([{ id: "mesa", name: "Mesa" }]);
  expect(JSON.stringify(people)).not.toContain("example.test");
  const items = await (await call("/connector/boards/esportes/items")).json() as any;
  expect(items.items).toHaveLength(1);
  expect(items.items[0]).toMatchObject({ owner: "mesa", ownerName: "Mesa", itemUrl: "https://farol.test/app?board=esportes&item=treino", calendarSync: { state: "not_sent" } });
  await expect(call("/connector/boards/esportes/items/ficha")).rejects.toMatchObject({ status: 404 });
});

it("aplica grupo/prioridade/pessoa/prazo da proposta e repete confirmação com a mesma trilha", async () => {
  records.get(`connectorTokens/${tokenId}`).scopes = ["read", "propose"];
  records.get("boards/esportes").groups.push("Calendário");
  const input = { boardId: board.id, action: "create", idempotencyKey: "trilha-grupo-2026", payload: { name: "Treino", group: "Calendário", priority: "Alta", owner: "mesa", due: "2027-01-15" } };
  const p = await (await call("/connector/proposals", "POST", input)).json() as any;
  const result = await approveProposal(db, session, p.id, true);
  expect(result).toMatchObject({ state: "approved", itemId: p.itemId, itemExists: true, groupUrl: "https://farol.test/app?board=esportes&group=Calend%C3%A1rio", proposalId: p.id });
  expect(records.get(`boards/esportes/items/${p.itemId}`)).toMatchObject(input.payload);
  const replay = await (await call("/connector/proposals", "POST", input)).json() as any;
  expect(replay).toMatchObject({ id: p.id, itemId: p.itemId, state: "approved" });
  expect(await approveProposal(db, session, p.id, true)).toMatchObject({ itemId: p.itemId, state: "approved" });
  await expect(call("/connector/proposals", "POST", { ...input, payload: { ...input.payload, name: "Outra operação" } })).rejects.toMatchObject({ status: 409 });
  const groups = await (await call("/connector/boards/esportes/groups")).json() as any;
  expect(groups.groups.map((g: any) => g.name)).toEqual(["Novos", "Calendário"]);
});

it("edita proposta com controle concorrente, mantém validade e impede editar depois de expirar", async () => {
  const p = await (await call("/connector/proposals", "POST", { boardId: board.id, action: "create", idempotencyKey: "editar-proposta", payload: { name: "Treino" } })).json() as any;
  const edit = (updatedAt: string) => route(new Request(`https://farol.test/api/v1/connector/proposals/${p.id}`, { method: "PATCH", headers: { Authorization: `Bearer ${secret}`, "If-Match": updatedAt }, body: JSON.stringify({ payload: { due: "2027-01-10", status: "Em andamento", owner: "mesa" } }) }), env);
  await expect(call(`/connector/proposals/${p.id}`, "PATCH", { payload: { due: "2027-01-10" } })).rejects.toMatchObject({ status: 428 });
  await expect(edit("versão-antiga")).rejects.toMatchObject({ status: 409 });
  const edited = await (await edit(p.updatedAt)).json() as any;
  expect(edited).toMatchObject({ id: p.id, expiresAt: p.expiresAt, idempotencyKey: p.idempotencyKey, payload: { name: "Treino", due: "2027-01-10", owner: "mesa" } });
  expect([...records.keys()].filter(k => k.startsWith("boards/esportes/items/"))).toHaveLength(0);
  records.get(`proposals/${p.id}`).createdAt = "2001-01-01T00:00:00Z";
  await expect(edit(edited.updatedAt)).rejects.toMatchObject({ status: 409 });
});

it("arquivamento por proposta só se aplica com confirmação humana", async () => {
  records.get(`connectorTokens/${tokenId}`).scopes = ["read", "propose"];
  const item = { ...newItem(board.id, "Treino"), id: "a" };
  records.set("boards/esportes/items/a", item);
  const p = await (await call("/connector/proposals", "POST", { boardId: board.id, itemId: "a", action: "archive", idempotencyKey: "arquivar-proposta", payload: {} })).json() as any;
  expect(records.get("boards/esportes/items/a").archived).toBe(false);
  expect(await approveProposal(db, session, p.id, true)).toMatchObject({ state: "approved", itemId: "a" });
  expect(records.get("boards/esportes/items/a")).toMatchObject({ archived: true, deleted: false });
  await expect(call("/connector/boards/esportes/items/a", "DELETE")).rejects.toMatchObject({ status: 403 });
});

it("cache privado evita releitura da coleção e ETag não ignora revogação nem perda do quadro", async () => {
  records.get(`connectorTokens/${tokenId}`).boardScope = "selected";
  records.get(`connectorTokens/${tokenId}`).boardIds = ["esportes"];
  const response = await call("/connector/boards/esportes/items");
  const etag = response.headers.get("ETag")!;
  expect(etag).toMatch(/^".+"$/);
  const pages = vi.mocked(db.page).mock.calls.length;
  const notModified = await route(new Request("https://farol.test/api/v1/connector/boards/esportes/items", { headers: { Authorization: `Bearer ${secret}`, "If-None-Match": etag } }), env);
  expect(notModified.status).toBe(304);
  expect(await notModified.text()).toBe("");
  expect(notModified.headers.get("X-Farol-Cache")).toBe("hit");
  expect(vi.mocked(db.page).mock.calls).toHaveLength(pages);
  records.get(`connectorTokens/${tokenId}`).revoked = true;
  await expect(call("/connector/boards/esportes/items")).rejects.toMatchObject({ status: 401 });
  records.get(`connectorTokens/${tokenId}`).revoked = false;
  records.delete("boards/esportes");
  await expect(call("/connector/boards/esportes/items")).rejects.toMatchObject({ status: 403 });
});

it("resumo e feed usam apenas o documento materializado e indicam lacunas na retenção", async () => {
  const summary = { ...emptyOverview(), ready: true, feedStartedAt: "2026-12-01T12:00:00Z", sequence: 105,
    events: [{ sequence: 105, type: "proposal.approved", at: "2026-12-27T12:00:00Z", itemId: "a", proposalId: "p", state: "approved", department: "Esportes" }] };
  overviewContribution(summary, "items", { ...newItem(board.id, "Treino"), department: "Esportes", owner: "mesa" }, 1);
  overviewContribution(summary, "items", newItem(board.id, "Sem atribuição"), 1);
  records.set("connectorOverviews/esportes", summary);
  const result = await (await call("/connector/boards/esportes/summary?department=Esportes")).json() as any;
  expect(result).toMatchObject({ ready: true, total: 1, open: 1, withoutOwner: 0, withoutDue: 1, byOwner: { mesa: { total: 1 } } });
  const ownerResult = await (await call("/connector/boards/esportes/summary?owner=mesa")).json() as any;
  expect(ownerResult).toMatchObject({ ready: true, total: 1, byOwner: { mesa: { total: 1 } } });
  const unassigned = await (await call("/connector/boards/esportes/summary?owner=")).json() as any;
  expect(unassigned).toMatchObject({ ready: true, total: 1, withoutOwner: 1, byOwner: { "": { total: 1 } } });
  const feed = await (await call("/connector/boards/esportes/events?cursor=104")).json() as any;
  expect(feed).toMatchObject({ resetRequired: false, cursor: "105", events: [{ type: "proposal.approved", itemUrl: "https://farol.test/app?board=esportes&item=a", proposalUrl: expect.stringContaining("proposal=p") }] });
  const stale = await (await call("/connector/boards/esportes/events?cursor=1")).json() as any;
  expect(stale).toMatchObject({ resetRequired: true, action: expect.any(String) });
  expect(db.query).not.toHaveBeenCalled(); expect(db.scan).not.toHaveBeenCalled(); expect(db.page).not.toHaveBeenCalled();
});

it("avisa duplicidade normalizada e exige ciência antes de confirmar", async () => {
  const summary = { ...emptyOverview(), ready: true };
  overviewContribution(summary, "items", { ...newItem(board.id, "Cotação: camisetas!"), owner: "mesa", due: "2027-01-15" }, 1);
  records.set("connectorOverviews/esportes", summary);
  const p = await (await call("/connector/proposals", "POST", { boardId: board.id, action: "create", idempotencyKey: "duplicidade-2026", payload: { name: "cotacao camisetas", owner: "mesa", due: "2027-01-15" } })).json() as any;
  expect(p.duplicateWarning).toMatchObject({ checked: true, count: 1 });
  await expect(approveProposal(db, session, p.id, true)).rejects.toMatchObject({ status: 409 });
  expect(records.get(`proposals/${p.id}`).state).toBe("pending");
  expect(await approveProposal(db, session, p.id, true, true)).toMatchObject({ state: "approved" });
});

it("novas credenciais de diretoria duram um ano e não concedem execução direta", async () => {
  const director: Actor = { ...session, member: { ...member, role: "member", department: "Esportes", teamIds: ["esportes"] } };
  const created = await createCredential(db, director, { name: "Muse Esportes", boardIds: ["esportes"], scopes: ["read", "propose"] });
  expect(Date.parse(created.expiresAt!) - Date.now()).toBeGreaterThan(364 * 86400000);
  await expect(createCredential(db, director, { name: "Muse", boardIds: ["esportes"], scopes: ["read", "write"], expiresInDays: 365 })).rejects.toMatchObject({ status: 400 });
  const permissions = await (await call("/connector/permissions")).json() as any;
  expect(permissions).toMatchObject({ credential: { name: "Muse", expiresAt: null }, permissions: { read: true, propose: true, write: true, archive: true, delete: true } });
});

it("documenta os novos contratos no OpenAPI e fornece saúde sem endereço pessoal", async () => {
  const spec = openapi("https://farol.test") as any;
  expect(spec.info.version).toBe("1.3.0");
  expect(spec.paths["/connector/proposals"].get).toBeTruthy();
  expect(spec.paths["/connector/proposals/{proposalId}"].patch.parameters).toContainEqual(expect.objectContaining({ name: "If-Match", required: true }));
  for (const suffix of ["people", "groups", "events", "summary"]) expect(spec.paths[`/connector/boards/{boardId}/${suffix}`].get).toBeTruthy();
  records.set("integrations/mesa-google", { email: "privado@example.test", refreshToken: "segredo", scopes: [], reconnectRequired: true });
  const health = await (await call("/connector/health")).json() as any;
  expect(health).toMatchObject({ calendar: { connected: false, error: expect.any(String), nextAttemptAt: null } });
  expect(JSON.stringify(health)).not.toMatch(/privado|segredo/);
});

it("diretor confirma demanda da própria diretoria no quadro compartilhado e não a de outra", async () => {
  const shared = { ...board, id: "shared", accessPolicy: "shared", department: "", visibility: "team", teamIds: [] };
  records.set("boards/shared", shared);
  records.set("members/mesa", { ...member, role: "member", department: "Esportes", teamIds: ["esportes"] });
  records.get(`connectorTokens/${tokenId}`).scopes = ["read", "propose"];
  const p = await (await call("/connector/proposals", "POST", { boardId: "shared", action: "create", idempotencyKey: "diretor-shared", payload: { name: "Treino", owner: "mesa", department: "Esportes" } })).json() as any;
  const director = { ...session, member: records.get("members/mesa") };
  const outsider = { ...director, member: { ...director.member, department: "Eventos" } };
  await expect(approveProposal(db, outsider, p.id, true)).rejects.toMatchObject({ status: 403 });
  expect(await approveProposal(db, director, p.id, true)).toMatchObject({ state: "approved", itemId: p.itemId });
  expect(records.get(`boards/shared/items/${p.itemId}`)).toMatchObject({ department: "Esportes", owner: "mesa" });
});
async function call(path: string, method = "GET", input?: object) { return route(request(path, method, input), env); }

it("renomeia grupo por proposta com antes/depois, confirmação, modelos, formulário e histórico", async () => {
  records.get(`connectorTokens/${tokenId}`).scopes = ["read", "propose"];
  records.get("boards/esportes").publicForm = { group:"Novos", fields:[] };
  records.set("boards/esportes/items/a", {...newItem(board.id,"Teste","Novos"),id:"a"});
  records.set("boards/esportes/templates/m", {id:"m",group:"Novos"});
  const proposal = await (await call("/connector/proposals", "POST", {boardId:board.id,action:"rename_group",idempotencyKey:"rename-group-test",payload:{group:"Novos",newName:"Calendário"}})).json() as any;
  expect(proposal).toMatchObject({before:{newName:"Novos"},after:{newName:"Calendário"}});
  expect(records.get("boards/esportes").groups).toEqual(["Novos"]);
  await approveProposal(db,session,proposal.id,true);
  expect(records.get("boards/esportes")).toMatchObject({groups:["Calendário"],publicForm:{group:"Calendário"}});
  expect(records.get("boards/esportes/items/a").group).toBe("Calendário");
  expect(records.get("boards/esportes/templates/m").group).toBe("Calendário");
  expect(records.get(`boards/esportes/activities/group-${proposal.id}`).text).toContain("Novos → Calendário");
  expect(records.get(`proposals/${proposal.id}`).state).toBe("approved");
});
it("escrita direta renomeia sem proposta, valida grupo/nome e mantém limite atômico", async () => {
  records.get(`connectorTokens/${tokenId}`).scopes = ["read","write"];
  await expect(call("/connector/boards/esportes/groups/rename","PATCH",{group:"Ausente",newName:"Outro"})).rejects.toMatchObject({status:404});
  await expect(call("/connector/boards/esportes/groups/rename","PATCH",{group:"Novos",newName:"  "})).rejects.toThrow();
  for(let n=0;n<201;n++) records.set(`boards/esportes/items/i${n}`,{...newItem(board.id,"Teste","Novos"),id:`i${n}`});
  await expect(call("/connector/boards/esportes/groups/rename","PATCH",{group:"Novos",newName:"Prontos"})).rejects.toMatchObject({status:422});
  expect(records.get("boards/esportes").groups).toEqual(["Novos"]);
  records.delete("boards/esportes/items/i200");
  expect((await call("/connector/boards/esportes/groups/rename","PATCH",{group:"Novos",newName:"Prontos"})).status).toBe(200);
  expect(records.get("boards/esportes").groups).toEqual(["Prontos"]);
  expect([...records.keys()].some(p=>p.startsWith("proposals/"))).toBe(false);
});
it("credencial de um ano com sete quadros escreve e recusa toda rota DELETE", async () => {
  const ids=["esportes",...Array.from({length:6},(_,n)=>`shared${n}`)];
  for(const id of ids.slice(1)) records.set(`boards/${id}`,{...board,id,accessPolicy:"shared",visibility:"team"});
  records.set("boards/financeiro",{...board,id:"financeiro",accessPolicy:"mesa"});
  const created=await createCredential(db,session,{name:"Diretoria",boardScope:"selected",boardIds:ids,scopes:["read","write"],expiresInDays:365});
  const credential=records.get(`connectorTokens/${await digest(created.token)}`);
  expect(credential.scopes).toEqual(["read","write"]);
  expect(Date.parse(credential.expiresAt)-Date.now()).toBeGreaterThan(364*86400000);
  records.set(`connectorTokens/${tokenId}`,credential);
  records.set("members/mesa",{...member,role:"member",department:"Esportes",teamIds:["esportes"]});
  expect((await (await call("/connector/boards")).json() as any).boards).toHaveLength(7);
  expect((await call("/connector/boards/esportes/items","POST",{name:"Treino"})).status).toBe(201);
  const paths=["", "/items/a", "/comments/a", "/documents/a", "/automations/a", "/templates/a", "/form", "/items/a/files/f", "/finance/a", "/groups/rename"];
  for(const suffix of paths) await expect(call("/connector/boards/esportes"+suffix,"DELETE")).rejects.toMatchObject({status:403});
  await expect(call("/connector/boards/esportes","PUT",{...board,groups:["Outro"]})).rejects.toMatchObject({status:403});
  await expect(call("/connector/boards/financeiro/groups/rename","PATCH",{group:"Novos",newName:"Outro"})).rejects.toMatchObject({status:403});
});
it("overview não consulta itens, não vaza quadros e sinaliza resumos ainda não preparados", async () => {
  records.set("boards/financeiro",{...board,id:"financeiro",accessPolicy:"mesa"});
  records.set("boards/eventos",{...board,id:"eventos",teamIds:["eventos"]});
  records.set("members/mesa",{...member,role:"member",department:"Esportes",teamIds:["esportes"]});
  const result=await (await call("/connector/overview")).json() as any;
  expect(result.boards).toEqual([{boardId:"esportes",name:"Esportes",ready:false,reason:expect.any(String),readyAt:null,action:{method:"POST",path:"/boards/esportes/connector-overview/prepare",repeatUntil:"ready=true",requires:"mesa"}}]);
  expect(db.query).not.toHaveBeenCalled(); expect(db.list).not.toHaveBeenCalled();
  expect(db.page).toHaveBeenCalledWith("boards",100,"");
  expect(db.getMany).toHaveBeenCalledWith(["connectorOverviews/esportes"]);
});
it("overview selected devolve contagens completas e pequenas somente do alcance atual",async()=>{
  const summary={...emptyOverview(),ready:true};
  overviewContribution(summary,"items",{...newItem(board.id,"Segredo"),description:"Nota privada",values:{notes:"Não copiar"}},1);
  records.set("connectorOverviews/esportes",summary);
  records.get(`connectorTokens/${tokenId}`).boardScope="selected";
  records.get(`connectorTokens/${tokenId}`).boardIds=["esportes"];
  records.set("boards/outro",{...board,id:"outro"});
  const result=await(await call("/connector/overview")).json() as any;
  expect(result.boards).toHaveLength(1);
  expect(result.boards[0]).toMatchObject({ready:true,total:1,withoutDue:1,byStatus:{"Não iniciado":1,Feito:0}});
  expect(JSON.stringify(result)).not.toMatch(/Segredo|Nota privada|Não copiar|outro/);
  expect(db.query).not.toHaveBeenCalled(); expect(db.page).not.toHaveBeenCalled();
});
it("proposta de grupo revalida origem e não executa após revogação",async()=>{
  records.get(`connectorTokens/${tokenId}`).scopes=["read","propose"];
  const input={boardId:board.id,action:"rename_group",idempotencyKey:"revoked-rename-group",payload:{group:"Novos",newName:"Calendário"}};
  const proposal=await(await call("/connector/proposals","POST",input)).json() as any;
  records.get(`connectorTokens/${tokenId}`).revoked=true;
  await expect(approveProposal(db,session,proposal.id,true)).rejects.toMatchObject({status:403});
  expect(records.get("boards/esportes").groups).toEqual(["Novos"]);
});

it("cria credencial sem expiração e preserva 30 dias/quadros fixos como padrão legado", async () => {
  const permanent = await createCredential(db, session, { name: "Muse institucional", boardScope: "all", scopes: ["read", "write", "delete"], expiresInDays: null });
  const stored = records.get(`connectorTokens/${await digest(permanent.token)}`);
  expect(stored).toMatchObject({ expiresAt: null, boardScope: "all", boardIds: [], userId: "mesa" });
  expect(JSON.stringify(stored)).not.toContain(permanent.token);
  const legacy = await createCredential(db, session, { name: "Leitura", boardIds: ["esportes"], scopes: ["read"] });
  expect(Date.parse(legacy.expiresAt!) - Date.now()).toBeGreaterThan(29 * 86400000);
  expect(records.get(`connectorTokens/${await digest(legacy.token)}`).boardScope).toBe("selected");
});
it("credenciais permanentes continuam revogáveis e dependem da conta ativa", async () => {
  expect((await authenticate(request("/connector/permissions"), env, db)).boardScope).toBe("all");
  records.get(`connectorTokens/${tokenId}`).revoked = true;
  await expect(call("/connector/permissions")).rejects.toMatchObject({ status: 401 });
  records.get(`connectorTokens/${tokenId}`).revoked = false;
  records.get("members/mesa").active = false;
  await expect(call("/connector/permissions")).rejects.toMatchObject({ status: 403 });
  expect(credentialActive({ revoked: false, expiresAt: "2000-01-01T00:00:00Z" })).toBe(false);
  expect(credentialActive({ revoked: false, expiresAt: undefined } as any)).toBe(false);
});
it("all inclui quadros futuros; selected mantém a restrição e conta rebaixada perde acesso", async () => {
  records.set("boards/futuro", { ...board, id: "futuro", accessPolicy: "mesa" });
  const actor = await authenticate(request("/connector/boards"), env, db);
  await expect(boardAccess(db, actor, "futuro")).resolves.toMatchObject({ id: "futuro" });
  expect((await (await call("/connector/boards")).json() as any).boards.map((b: Board) => b.id)).toContain("futuro");
  records.get(`connectorTokens/${tokenId}`).boardScope = "selected";
  records.get(`connectorTokens/${tokenId}`).boardIds = ["esportes"];
  await expect(call("/connector/boards/futuro")).rejects.toMatchObject({ status: 403 });
  records.get(`connectorTokens/${tokenId}`).boardScope = "all";
  records.set("members/mesa", { ...member, role: "member", department: "Esportes", teamIds: ["esportes"] });
  await expect(call("/connector/boards/futuro")).rejects.toMatchObject({ status: 403 });
});
it.each([["read"], ["read", "propose"]])("consulta/propostas não ganham execução direta: %j", async (...scopes) => {
  records.get(`connectorTokens/${tokenId}`).scopes = scopes;
  await expect(call("/connector/boards/esportes/items", "POST", { name: "Invasão" })).rejects.toMatchObject({ status: 403 });
  await expect(call("/connector/boards/esportes", "DELETE")).rejects.toMatchObject({ status: 403 });
});
it("mesa com all cria quadro, cria/edita/exclui item diretamente e arquiva quadro", async () => {
  const created = await call("/connector/boards", "POST", { ...board, name: "Quadro novo" });
  expect(created.status).toBe(201);
  const newBoard = await created.json() as Board;
  expect(newBoard.id).not.toBe(board.id);
  const itemResponse = await call(`/connector/boards/${newBoard.id}/items`, "POST", { name: "Uniforme", values: { anyTextColumn: "M" } });
  expect(itemResponse.status).toBe(201);
  const item = await itemResponse.json() as ReturnType<typeof newItem>;
  expect((await (await call(`/connector/boards/${newBoard.id}/items/${item.id}`, "PATCH", { name: "Uniforme M", description: "Pedido" })).json() as any).name).toBe("Uniforme M");
  await call(`/connector/boards/${newBoard.id}/items/${item.id}`, "DELETE");
  expect(records.get(`boards/${newBoard.id}/items/${item.id}`).deleted).toBe(true);
  await call(`/connector/boards/${newBoard.id}`, "DELETE");
  expect(records.get(`boards/${newBoard.id}`).archived).toBe(true);
  expect([...records.keys()].some(p => p.startsWith("proposals/"))).toBe(false);
});
it("diretorias não criam quadros e tokens selecionados não escapam para novos quadros", async () => {
  records.get(`connectorTokens/${tokenId}`).boardScope = "selected";
  records.get(`connectorTokens/${tokenId}`).boardIds = [board.id];
  await expect(call("/connector/boards", "POST", board)).rejects.toMatchObject({ status: 403 });
  await expect(call("/connector/boards/new-board", "PUT", board)).rejects.toMatchObject({ status: 403 });
  records.get(`connectorTokens/${tokenId}`).boardScope = "all";
  records.set("members/mesa", { ...member, role: "member", department: "Esportes", teamIds: ["esportes"] });
  await expect(call("/connector/boards", "POST", board)).rejects.toMatchObject({ status: 403 });
  expect((await (await call("/connector/permissions")).json() as any).canCreateBoards).toBe(false);
});
it("escopo write sem delete não exclui nem arquiva por outro método", async () => {
  records.get(`connectorTokens/${tokenId}`).scopes = ["read", "write"];
  const item = { ...newItem(board.id, "Pedido"), id: "pedido" }; records.set("boards/esportes/items/pedido", item);
  await expect(call("/connector/boards/esportes/items/pedido", "DELETE")).rejects.toMatchObject({ status: 403 });
  await expect(call("/connector/boards/esportes/items/pedido", "PATCH", { archived: true })).rejects.toMatchObject({ status: 403 });
  await expect(call("/connector/boards/esportes", "PATCH", { archived: true })).rejects.toMatchObject({ status: 403 });
  await expect(call("/connector/boards/esportes/columns/c/options/o", "POST", { action: "delete" })).rejects.toMatchObject({ status: 403 });
});
it("diretoria edita suas demandas, sem acesso ao Financeiro ou de outra diretoria", async () => {
  records.set("members/mesa", { ...member, role: "member", department: "Esportes", teamIds: ["esportes"] });
  records.set("boards/shared", { ...board, id: "shared", accessPolicy: "shared", visibility: "team" });
  records.set("boards/shared/items/eventos", { ...newItem("shared", "Evento"), id: "eventos", department: "Eventos" });
  await expect(call("/connector/boards/shared/items/eventos", "PATCH", { name: "Trocar" })).rejects.toMatchObject({ status: 403 });
  records.set("boards/gestao-financeiro", { ...board, id: "gestao-financeiro", accessPolicy: "mesa" });
  await expect(call("/connector/boards/gestao-financeiro/finance")).rejects.toMatchObject({ status: 403 });
  expect((await call("/connector/boards/esportes/items", "POST", { name: "Treino" })).status).toBe(201);
});
it("exclui automação com auditoria atômica e bloqueia credenciais/autoaprovação via token", async () => {
  records.set("boards/esportes/automations/a", { id: "a", boardId: "esportes", name: "Rotina", enabled: true });
  await call("/connector/boards/esportes/automations/a", "DELETE");
  expect(records.has("boards/esportes/automations/a")).toBe(false);
  expect(db.removeWithAudit).toHaveBeenCalled();
  await expect(call("/connector/tokens", "POST", { name: "Escapar" })).rejects.toMatchObject({ status: 403 });
  await expect(call("/proposals/test/approve", "POST", {})).rejects.toMatchObject({ status: 403 });
  await expect(call("/inbox")).rejects.toMatchObject({ status: 403 });
});
it("OpenAPI mantém endpoints/operações legados e documenta a execução direta", () => {
  const spec = openapi("https://farol.test");
  expect(spec.paths["/connector/boards"].get.operationId).toBe("listBoards");
  expect(spec.paths["/connector/proposals"].post.operationId).toBe("proposeChange");
  expect(spec.paths["/connector/boards/{boardId}/items/{itemId}"].delete.description).toContain("delete");
  expect(spec.paths["/connector/boards"].post.requestBody.content["application/json"].schema.properties.columns).toBeDefined();
  const ids = Object.values(spec.paths).flatMap(p => Object.values(p).map((op: any) => op.operationId));
  expect(new Set(ids).size).toBe(ids.length);
});
it("credencial permanente com all continua propondo e só altera após aprovação humana", async () => {
  records.get(`connectorTokens/${tokenId}`).scopes = ["read", "propose"];
  const proposal = await (await call("/connector/proposals", "POST", { boardId: board.id, action: "create", idempotencyKey: "permanent-proposal", payload: { name: "Aprovação necessária" } })).json() as any;
  expect(records.has(`boards/${board.id}/items/${proposal.itemId}`)).toBe(false);
  await approveProposal(db, session, proposal.id, true);
  expect(records.get(`boards/${board.id}/items/${proposal.itemId}`).name).toBe("Aprovação necessária");
  expect(records.get(`proposals/${proposal.id}`).state).toBe("approved");
});
it("exclusão financeira preserva auditoria e deixa de compor a listagem", async () => {
  const financial = { ...board, id: "marine-financeiro", accessPolicy: "mesa" };
  records.set("boards/marine-financeiro", financial);
  await call("/connector/boards/marine-financeiro/finance/entrada", "PUT", { date: "2026-12-22", description: "Inscrição", direction: "entrada", amountCents: 1000, category: "Eventos", event: "Copa", department: "Esportes", payment: "Pix", receipt: "" });
  await call("/connector/boards/marine-financeiro/finance/entrada", "DELETE");
  expect(records.get("boards/marine-financeiro/finance/entrada")).toMatchObject({ amountCents: 1000, deleted: true });
  expect((await (await call("/connector/boards/marine-financeiro/finance")).json() as any).items).toEqual([]);
});

it.each(["original", "reordered", "changed"])("aprova atualização de status via caixa de entrada com versão do quadro %s", async version => {
  records.get(`connectorTokens/${tokenId}`).scopes = ["read", "propose"];
  const itemPath = `boards/${board.id}/items/importado`;
  const original = { ...newItem(board.id, "Item importado", "Novos"), id: "importado", status: "Em andamento" };
  records.set(itemPath, original);
  const created = await call("/connector/proposals", "POST", {
    boardId: board.id, itemId: original.id, action: "update",
    idempotencyKey: "status-regression", payload: { status: "Feito" },
  });
  expect(created.status).toBe(201);
  const proposal = await created.json() as any;
  expect(records.get(`proposals/${proposal.id}`).state).toBe("pending");
  expect(records.get(itemPath)).toEqual(original);
  const signalBefore = records.get("inboxSignals/mesa").revision;

  const versioned = vi.mocked(db.versioned).getMockImplementation()!;
  vi.spyOn(DB.prototype, "versioned").mockImplementation(async path => {
    const result = await versioned(path);
    if (path !== `boards/${board.id}` || !result) return result;
    if (version === "reordered") {
      const reordered = Object.fromEntries(Object.entries(result.data as object).reverse());
      expect(reordered).toEqual(records.get(path));
      expect(JSON.stringify(reordered)).not.toBe(JSON.stringify(records.get(path)));
      return { ...result, data: reordered } as any;
    }
    if (version === "changed") return { ...result, data: { ...result.data as object, updatedAt: "2026-12-22T20:00:00Z", columns: [{ id: "new", name: "Nova coluna", type: "text" }] } } as any;
    return result;
  });
  const approve = () => route(new Request(`https://farol.test/api/v1/proposals/${proposal.id}/approve`, {
    method: "POST", headers: { Authorization: "Bearer human-session" },
  }), env);
  if (version === "changed") {
    await expect(approve()).rejects.toMatchObject({ status: 409, message: "As colunas mudaram; reabra o quadro." });
    expect(records.get(itemPath)).toEqual(original);
    expect(records.get(`proposals/${proposal.id}`).state).toBe("pending");
    expect(records.get("inboxSignals/mesa").revision).toBe(signalBefore);
    return;
  }
  const approved = await approve();
  expect(approved.status).toBe(200);
  expect(await approved.json()).toMatchObject({ state: "approved", itemId: "importado", itemExists: true, itemUrl: expect.stringContaining("item=importado") });
  expect(records.get(`proposals/${proposal.id}`)).toMatchObject({ state: "approved", reviewedBy: "mesa" });
  expect(records.get(itemPath)).toMatchObject({ status: "Feito", completedAt: expect.any(String) });
  expect(records.get("inboxSignals/mesa").revision).not.toBe(signalBefore);
  expect(db.commit).toHaveBeenCalledWith(expect.arrayContaining([
    expect.objectContaining({ path: `boards/${board.id}`, updateTime: "v1" }),
  ]));
});


async function productsProposal() {
  const products = { ...board, id: "marine-2027-dir-produtos", name: "PRODUTOS", department: "Produtos", teamIds: ["dir-produtos"] };
  const director = { ...member, role: "member" as const, department: "Produtos", teamIds: ["dir-produtos"] };
  records.set(`boards/${products.id}`, products);
  records.set("members/mesa", director);
  records.get(`connectorTokens/${tokenId}`).scopes = ["read", "propose"];
  const proposal = await (await call("/connector/proposals", "POST", {
    boardId: products.id, action: "create", idempotencyKey: "products-confirmation",
    payload: { name: "Comparar cotação Cebá e Clara", owner: director.id, department: "Produtos" },
  })).json() as any;
  return { products, director, proposal, actor: { ...session, member: director }, itemPath: `boards/${products.id}/items/${proposal.itemId}` };
}

it("confirma criação de diretoria atomicamente e encontra no quadro, busca e Minhas demandas", async () => {
  const { products, proposal, actor, itemPath } = await productsProposal();
  const rows = (path: string) => [...records].filter(([key]) => key.startsWith(path + "/") && !key.slice(path.length + 1).includes("/")).map(([, value]) => structuredClone(value));
  vi.spyOn(DB.prototype, "scan").mockImplementation(async (path, n = 100, after = "") => rows(path).filter(row => row.id > after).sort((a,b) => a.id.localeCompare(b.id)).slice(0,n));
  vi.mocked(db.commit).mockClear();
  await approveProposal(db, actor, proposal.id, true);
  expect(db.commit).toHaveBeenCalledTimes(1);
  expect(db.commit).toHaveBeenCalledWith(expect.arrayContaining([
    expect.objectContaining({ path: itemPath, create: true, data: expect.objectContaining({ boardId: products.id, department: "Produtos", group: "Novos", owner: "mesa", archived: false, deleted: false }) }),
    expect.objectContaining({ path: `proposals/${proposal.id}`, updateTime: "v1", data: expect.objectContaining({ state: "approved" }) }),
  ]));
  const human = async (path: string) => (await route(new Request(`https://farol.test/api/v1${path}`, { headers: { Authorization: "Bearer human-session" } }), env)).json() as Promise<any>;
  expect((await human(`/boards/${products.id}/items`)).items).toContainEqual(records.get(itemPath));
  expect((await human(`/boards/${products.id}/assigned`)).items).toContainEqual(records.get(itemPath));
  const { discoveryPage } = await import("../worker/discovery");
  expect((await discoveryPage(db, actor, new URL(`https://farol.test/search?q=Ceba&cursor=${encodeURIComponent(btoa(JSON.stringify({boardId:products.id, boardAfter:"", after:""})))}`))).items).toContainEqual(expect.objectContaining({ id: proposal.itemId, boardId: products.id }));
  expect((await human("/inbox")).proposals).toEqual([]);
  await approveProposal(db, actor, proposal.id, true);
  expect(db.commit).toHaveBeenCalledTimes(1);
});

it("falha no commit de criação mantém a proposta pendente na caixa e permite nova tentativa", async () => {
  const { proposal, actor, itemPath } = await productsProposal();
  const commit = vi.mocked(db.commit).getMockImplementation()!;
  vi.mocked(db.commit).mockClear().mockImplementationOnce(async writes => {
    expect(writes).toEqual(expect.arrayContaining([expect.objectContaining({path:itemPath}), expect.objectContaining({path:`proposals/${proposal.id}`})]));
    throw new HttpError(503, "Falha de criação simulada");
  });
  await expect(approveProposal(db, actor, proposal.id, true)).rejects.toThrow("Falha de criação simulada");
  expect(db.commit).toHaveBeenCalledTimes(1);
  expect(records.has(itemPath)).toBe(false);
  expect(records.get(`proposals/${proposal.id}`).state).toBe("pending");
  const { readInbox } = await import("../worker/inbox");
  expect((await readInbox(db,actor)).proposals.map(p=>p.id)).toContain(proposal.id);
  vi.mocked(db.commit).mockImplementation(commit);
  await approveProposal(db, actor, proposal.id, true);
  expect(records.has(itemPath)).toBe(true);
});

it("resposta perdida após commit não desfaz aprovação nem duplica o item no retry", async () => {
  const { proposal, actor, itemPath } = await productsProposal();
  const commit = vi.mocked(db.commit).getMockImplementation()!;
  vi.mocked(db.commit).mockClear().mockImplementationOnce(async writes => { await commit(writes); throw Error("Resposta perdida"); });
  await expect(approveProposal(db, actor, proposal.id, true)).rejects.toThrow("Resposta perdida");
  expect(records.get(`proposals/${proposal.id}`).state).toBe("approved");
  const saved = records.get(itemPath);
  await approveProposal(db, actor, proposal.id, true);
  expect(db.commit).toHaveBeenCalledTimes(1);
  expect(records.get(itemPath)).toEqual(saved);
});

it("duas confirmações simultâneas disputam a mesma versão sem duplicar efeitos", async () => {
  const { proposal, actor, itemPath } = await productsProposal();
  const versions = new Map<string, string>();
  vi.mocked(db.versioned).mockImplementation(async path => records.has(path)
    ? { data: structuredClone(records.get(path)), updateTime: versions.get(path) ?? "v1" } : null);
  vi.mocked(db.commit).mockImplementation(async writes => {
    // Firestore rejects the whole commit before applying any write on a failed precondition.
    for (const w of writes) {
      if ((w.create && records.has(w.path)) || (w.updateTime && w.updateTime !== (versions.get(w.path) ?? "v1")))
        throw new HttpError(409, "Conflito de versão");
    }
    for (const w of writes) {
      records.set(w.path, structuredClone(w.data));
      versions.set(w.path, "v2");
    }
  });
  const results = await Promise.allSettled([
    approveProposal(db, actor, proposal.id, true), approveProposal(db, actor, proposal.id, true),
  ]);
  expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
  expect(results.filter(r => r.status === "rejected")).toHaveLength(1);
  expect(records.get(`proposals/${proposal.id}`).state).toBe("approved");
  expect(records.has(itemPath)).toBe(true);
  expect([...records.keys()].filter(p => p.startsWith(`boards/${proposal.boardId}/activities/`))).toHaveLength(1);
});

it.each(["group", "collision"])("não fecha proposta nem sobrescreve dados com destino inválido: %s", async kind => {
  const { proposal, actor, itemPath } = await productsProposal();
  if (kind === "group") records.get(`proposals/${proposal.id}`).payload.group = "Inexistente";
  else records.set(itemPath, { ...newItem(proposal.boardId,"Já existente","Novos"),id:proposal.itemId });
  vi.mocked(db.commit).mockClear();
  await expect(approveProposal(db,actor,proposal.id,true)).rejects.toMatchObject({status:kind === "group" ? 400 : 409});
  expect(db.commit).not.toHaveBeenCalled();
  expect(records.get(`proposals/${proposal.id}`).state).toBe("pending");
  if (kind === "collision") expect(records.get(itemPath).name).toBe("Já existente");
});

it("conector da origem propõe somente department e destino confirma sem permissões extras", async () => {
  const shared = { ...board, accessPolicy: "shared", visibility: "team", department: "" };
  records.set(`boards/${board.id}`, shared);
  const marketing = { ...member, role: "member", department: "Marketing" };
  const products = { ...member, id: "produtos", role: "member", department: "Produtos" } as Member;
  records.set("members/mesa", marketing); records.set("members/produtos", products);
  records.get(`connectorTokens/${tokenId}`).scopes = ["read", "propose"];
  const original = { ...newItem(board.id, "Campanha", "Novos"), id: "transfer", department: "Marketing" };
  records.set(`boards/${board.id}/items/transfer`, original);
  const input = { boardId: board.id, itemId: original.id, action: "update", idempotencyKey: "transfer-connector", payload: { department: "Produtos" } };
  const p = await (await call("/connector/proposals", "POST", input)).json() as any;
  expect(p.state).toBe("pending");
  expect(records.get(`boards/${board.id}/items/transfer`)).toEqual(original);
  await expect(call("/connector/proposals", "POST", { ...input, idempotencyKey: "mixed-transfer", payload: { department: "Produtos", name: "Extra" } })).rejects.toMatchObject({ status: 403 });
  await approveProposal(db, { ...session, uid: products.id, member: products }, p.id, true);
  expect(records.get(`boards/${board.id}/items/transfer`)).toMatchObject({ department: "Produtos", name: original.name });
  records.set(`boards/${board.id}/items/screen-transfer`, { ...original, id: "screen-transfer" });
  const screen = await route(new Request(`https://farol.test/api/v1/boards/${board.id}/items/screen-transfer/transfer`, {
    method: "POST", headers: { Authorization: "Bearer firebase-session", "Content-Type": "application/json" },
    body: JSON.stringify({ department: "Produtos", sourceUpdatedAt: original.updatedAt }),
  }), env);
  expect(screen.status).toBe(201);
  const screenProposal = await screen.json() as any;
  expect(screenProposal).toMatchObject({ source: "farol", state: "pending", payload: { department: "Produtos" } });
  await approveProposal(db, { ...session, uid: products.id, member: products }, screenProposal.id, false);
  expect(records.get(`boards/${board.id}/items/screen-transfer`).department).toBe("Marketing");
});
