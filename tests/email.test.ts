import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fixture, member, board, event } from "./email-fixture";
import { defaultEmailPreferences } from "../shared/email";
import { emailRoute, emailOutbox } from "../worker/email";
import { emailTemplate } from "../worker/email-queue";
import { DB, type Env } from "../worker/db";
import { processAutomationEvent } from "../worker/operations";
import { proposalNoticeWrites } from "../worker/proposal-notifications";
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-23T12:00:00Z")); vi.stubGlobal("fetch",vi.fn(async()=>Response.json({id:"mock"}))); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const advance = (ms=900001) => vi.setSystemTime(Date.now()+ms);
it("agrupa, espera 15 minutos, deduplica no retry do evento e no redeploy", async()=>{
  const f=fixture();await f.register();await f.call("/enqueue",{event:event("a")});await f.call("/enqueue",{event:event("b")});await f.call("/enqueue",{event:event("a")});
  await f.alarm();expect(fetch).not.toHaveBeenCalled();advance();f.restart();await f.alarm();expect(fetch).toHaveBeenCalledTimes(1);
  const payload=JSON.parse(vi.mocked(fetch).mock.calls[0][1]!.body as string);expect(payload.text).toContain("Item a");expect(payload.text).toContain("Item b");expect(payload.to).toEqual([member.email]);
  await f.call("/enqueue",{event:event("a")});advance();await f.alarm();expect(fetch).toHaveBeenCalledTimes(1);
  expect(JSON.stringify([...f.records].filter(([k])=>k.startsWith("log/")))).not.toContain("Item a");
});
it("não envia dois lotes em menos de 15 minutos e mantém payload/chave no backoff",async()=>{
  const f=fixture();await f.register();await f.call("/enqueue",{event:event("a")});advance();vi.mocked(fetch).mockRejectedValueOnce(Error("timeout"));await f.alarm();
  const first=vi.mocked(fetch).mock.calls[0][1]!;f.restart();advance(120001);await f.alarm();const retry=vi.mocked(fetch).mock.calls[1][1]!;
  expect(retry.body).toBe(first.body);expect(retry.headers).toEqual(first.headers);
  await f.call("/enqueue",{event:event("b")});advance(900001);await f.alarm();expect(fetch).toHaveBeenCalledTimes(3);
});
it.each(["day","month"])("respeita limite %s e preserva lote até o próximo período",async(kind)=>{
  const f=fixture();await f.register();f.records.set(kind==="day"?"day/2026-12-23":"month/2026-12",kind==="day"?100:3000);
  await f.call("/enqueue",{event:event("a")});advance();await f.alarm();expect(fetch).not.toHaveBeenCalled();expect([...f.records.keys()].some(k=>k.startsWith("batch/"))).toBe(true);
  vi.setSystemTime(new Date(kind==="day"?"2026-12-24T00:00:01Z":"2027-01-01T00:00:01Z"));await f.alarm();expect(fetch).toHaveBeenCalledTimes(1);
});
it("trata cota do provedor sem perder aviso, aguarda reset e retoma",async()=>{
  const f=fixture();await f.register();await f.call("/enqueue",{event:event("a")});advance();vi.mocked(fetch).mockResolvedValueOnce(Response.json({name:"daily_quota_exceeded"},{status:429}));await f.alarm();
  advance(3600000);await f.alarm();expect(fetch).toHaveBeenCalledTimes(1);vi.setSystemTime(new Date("2026-12-24T00:00:01Z"));await f.alarm();expect(fetch).toHaveBeenCalledTimes(2);
});
it("retém tentativa ambígua após 23h com alerta, sem arriscar duplicação",async()=>{
  const f=fixture();await f.register();await f.call("/enqueue",{event:event("a")});advance();vi.mocked(fetch).mockRejectedValueOnce(Error());await f.alarm();advance(23*3600000);f.restart();await f.alarm();expect(fetch).toHaveBeenCalledTimes(1);expect([...f.records.keys()].filter(k=>k.startsWith("held/"))).toHaveLength(1);
});
it("não envia sem configuração ou cadastro; retoma após registro sem leituras Firestore",async()=>{
  const f=fixture();f.env.RESEND_API_KEY=undefined;await f.call("/enqueue",{event:event("a")});advance();await f.alarm();expect(fetch).not.toHaveBeenCalled();f.env.RESEND_API_KEY="mock";await f.alarm();expect(fetch).not.toHaveBeenCalled();await f.register();advance(3600001);await f.alarm();expect(fetch).toHaveBeenCalledTimes(1);
});
it.each(["revogado","financeiro","preferencia","diretoria","bloqueado"])("protege conteúdo: %s",async(mode)=>{
  const f=fixture();await f.register();const e=event("a");
  if(mode==="financeiro")e.board={...board,id:"marine-2027-financeiro",name:"FINANCEIRO",accessPolicy:"shared"};
  if(mode==="diretoria")e.board={...board,department:"Eventos"};
  await f.call("/enqueue",{event:e});
  if(mode==="revogado")await f.call("/observe",{writes:[{path:`members/${member.id}`,data:{...member,active:false},version:"2026-12-23T12:00:00Z"}]});
  if(mode==="preferencia")await f.call("/preferences",{member,preferences:{...defaultEmailPreferences,proposal:false}});
  if(mode==="bloqueado")await f.call("/lock",{paths:[`boards/${board.id}`]});
  advance();await f.alarm();expect(fetch).not.toHaveBeenCalled();
});
it("snapshot antigo de membro não desfaz revogação confirmada",async()=>{
  const f=fixture();await f.register();await f.call("/observe",{writes:[{path:`members/${member.id}`,data:{...member,active:false},version:"2026-12-23T12:00:00Z"}]});await f.register();await f.call("/enqueue",{event:event("a")});advance();await f.alarm();expect(fetch).not.toHaveBeenCalled();
});
it("proposta confirmada durante a janela de agrupamento deixa de ser enviada",async()=>{
  const f=fixture();await f.register();await f.call("/enqueue",{event:{...event("a"),proposalId:"p"}});
  await f.call("/observe",{writes:[{path:"proposals/p",data:{state:"approved"},version:"2026-12-23T12:01:00Z"}]});
  advance();await f.alarm();expect(fetch).not.toHaveBeenCalled();
});
it("recusa de cota depois de timeout não apaga a incerteza da primeira tentativa",async()=>{
  const f=fixture();await f.register();await f.call("/enqueue",{event:event("a")});advance();vi.mocked(fetch).mockRejectedValueOnce(Error("timeout"));await f.alarm();advance(120001);
  vi.mocked(fetch).mockResolvedValueOnce(Response.json({name:"monthly_quota_exceeded"},{status:429}));await f.alarm();vi.setSystemTime(new Date("2027-01-01T00:00:01Z"));await f.alarm();expect(fetch).toHaveBeenCalledTimes(2);expect([...f.records.keys()].filter(k=>k.startsWith("held/"))).toHaveLength(1);
});
it("uma operação não libera locks concorrentes e confirmação antiga não desfaz permissões novas",async()=>{
  const f=fixture();await f.register();const path=`boards/${board.id}`;
  await f.call("/lock",{paths:[path],token:"a"});await f.call("/lock",{paths:[path],token:"b"});
  await f.call("/observe",{token:"a",writes:[{path,data:board,version:"2026-12-23T12:00:00Z"}]});
  expect(f.records.get(`lock/${path}`)).toEqual(["b"]);
  await f.call("/observe",{token:"b",writes:[{path,data:{...board,accessPolicy:"mesa"},version:"2026-12-23T12:01:00Z"}]});
  await f.call("/observe",{token:"a",writes:[{path,data:board,version:"2026-12-23T12:00:00Z"}]});
  await f.call("/enqueue",{event:event("a")});advance();await f.alarm();expect(fetch).not.toHaveBeenCalled();
});
it("templates escapam HTML, não inventam campos e usam link do item",()=>{
  const payload=emailTemplate([{...event("a"),name:'<script>alert("x")</script>'}],"https://farol.example.test");expect(payload.html).not.toContain("<script>");expect(payload.html).toContain("a definir");expect(payload.text).toContain("?board=");expect(payload.text).toContain("item=a");
});
it("preserva outbox em falha e não consulta Firestore para montar o envio",async()=>{
  const db=new DB({EMAIL_QUEUE:{idFromName:()=>"id",get:()=>({fetch:async()=>{throw Error("offline");}})}} as unknown as Env);
  vi.spyOn(db,"list").mockResolvedValue(emailOutbox(event("a")).map(w=>w.data));const read=vi.spyOn(db,"get");const remove=vi.spyOn(db,"remove").mockResolvedValue(undefined);await processAutomationEvent(db);expect(read).not.toHaveBeenCalled();expect(remove).not.toHaveBeenCalled();
});
it("proposta usa os membros já lidos e destina somente à conta dona do quadro",async()=>{
  const db=new DB({}as Env);vi.spyOn(db,"list").mockResolvedValue([member,{...member,id:"mesa",email:"contato.aaaclp@gmail.com",department:"Mesa",role:"admin"}]);const writes=await proposalNoticeWrites(db,board,{id:"p",userId:member.id});expect(db.list).toHaveBeenCalledTimes(1);expect(writes.filter(w=>w.path.startsWith("automationEvents/"))).toHaveLength(1);
});
it("teste exige admin e preferências só aceitam categorias conhecidas",async()=>{
  const db=new DB({}as Env),actor:any={uid:member.id,member,connector:false};await expect(emailRoute(new Request("https://app/email/test",{method:"POST"}),db,actor,"/email/test")).rejects.toMatchObject({status:403});await expect(emailRoute(new Request("https://app/email",{method:"PUT",body:JSON.stringify({secret:"no"})}),db,actor,"/email")).rejects.toThrow();
});
it("retomada administrativa exige conferência e conserva chave/payload do lote",async()=>{
  const f=fixture();await f.register();await f.call("/enqueue",{event:event("a")});advance();vi.mocked(fetch).mockResolvedValueOnce(Response.json({name:"validation_error"},{status:401}));await f.alarm();
  const batch=[...f.records.values()].find(v=>v.held);expect((await f.call("/retry",{batchId:batch.id,confirmedNotDelivered:false})).status).toBe(409);
  await f.call("/retry",{batchId:batch.id,confirmedNotDelivered:true});advance();await f.alarm();expect(fetch).toHaveBeenCalledTimes(2);expect(vi.mocked(fetch).mock.calls[0][1]!.body).toBe(vi.mocked(fetch).mock.calls[1][1]!.body);
});
it("reconciliação não libera locks criados depois da revisão",async()=>{
  const f=fixture();const path=`boards/${board.id}`;await f.call("/lock",{paths:[path],token:"old"});const locks=await(await f.call("/locks",{})).json();
  await f.call("/lock",{paths:[path],token:"new"});await f.call("/reconcile",{locks,writes:[{path,data:board,version:"2026-12-23T12:00:00Z"}]});expect(f.records.get(`lock/${path}`)).toEqual(["new"]);
});
