import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DB, HttpError } from "../worker/db";
import { emptyOverview, overviewContribution, overviewNumbers } from "../shared/connector-overview";
import { overviewWrites, rebuildOverview } from "../worker/connector-overview";
import { newItem } from "../shared/model";

let db: DB, records: Map<string, any>, versions: Map<string,string>;
const board = {id:"shared",name:"Compartilhado",accessPolicy:"shared",visibility:"team",groups:["Novos"],updatedAt:"2026-12-01T12:00:00Z"};
const actor: any = {uid:"mesa",connector:false,member:{id:"mesa",role:"admin",active:true}};
beforeEach(()=>{
  db=new DB({} as any); records=new Map([["boards/shared",board]]); versions=new Map([["boards/shared","v1"]]);
  vi.spyOn(db,"get").mockImplementation(async path=>structuredClone(records.get(path)??null));
  vi.spyOn(db,"versioned").mockImplementation(async path=>records.has(path)?{data:structuredClone(records.get(path)),updateTime:versions.get(path)??"v1"}:null);
  vi.spyOn(db,"versionedMany").mockImplementation(async paths=>new Map(paths.filter(p=>records.has(p)).map(p=>[p,{data:structuredClone(records.get(p)),updateTime:versions.get(p)??"v1"}])));
});
afterEach(()=>vi.restoreAllMocks());
const item = (id="a")=>({...newItem("shared","Não copiar notas"),id,status:"Em andamento",due:"2026-12-20",updatedAt:"2026-12-10T12:00:00Z"});
it("calcula limites de prazo, 168 horas, concluídos, excluídos e expiração sem novas leituras",()=>{
  const summary=emptyOverview();
  overviewContribution(summary,"items",item(),1);
  overviewContribution(summary,"items",{...item("b"),due:"2026-12-29",updatedAt:"2026-12-15T12:00:00Z"},1);
  overviewContribution(summary,"items",{...item("c"),status:"Feito",due:""},1);
  overviewContribution(summary,"items",{...item("d"),deleted:true},1);
  overviewContribution(summary,"items",{...item("e"),archived:true},1);
  overviewContribution(summary,"items",{...item("f"),managedRecord:{kind:"participant",id:"f"}},1);
  overviewContribution(summary,"proposals",{state:"pending",createdAt:"2026-12-15T12:00:00Z"},1);
  overviewContribution(summary,"proposals",{state:"pending",createdAt:"2026-12-21T12:00:00Z"},1);
  expect(overviewNumbers(summary,new Date("2026-12-22T12:00:00Z"))).toMatchObject({total:3,overdue:1,dueIn7Days:1,withoutDue:1,stale:1,pendingProposals:1,byStatus:{"Em andamento":2,Feito:1}});
  expect(JSON.stringify(summary)).not.toContain("Não copiar notas");
});
it("produz deltas de criação, edição, lixeira, restauração e mudança de quadro da proposta",async()=>{
  const summary={...emptyOverview(),ready:true,phase:"done"};
  overviewContribution(summary as any,"items",item(),1);
  overviewContribution(summary as any,"proposals",{state:"pending",createdAt:"2026-12-21"},1);
  records.set("connectorOverviews/shared",summary); records.set("boards/shared/items/a",item());
  records.set("proposals/p",{boardId:"shared",state:"pending",createdAt:"2026-12-21"});
  let writes=await overviewWrites(db,[{path:"boards/shared/items/a",data:{...item(),deleted:true}},{path:"proposals/p",data:{boardId:"other",state:"pending",createdAt:"2026-12-21"}}]);
  expect(writes.find(w=>w.path==="connectorOverviews/shared")!.data).toMatchObject({total:0,pending:{}});
  expect(writes.find(w=>w.path==="connectorOverviews/other")!.data.ready).toBe(false);
  writes=await overviewWrites(db,[{path:"boards/shared/items/a",data:{...item(),due:"",status:"Feito"}}]);
  expect(writes[0].data).toMatchObject({total:1,withoutDue:1,statuses:{Feito:1},due:{},updated:{}});
});
it("a fronteira real commit/set/remove grava resumo e precondições no mesmo commit REST",async()=>{
  records.set("connectorOverviews/shared",{...emptyOverview(),ready:true,phase:"done"});
  const wire=vi.spyOn(db,"request").mockResolvedValue({});
  await db.set("boards/shared/items/a",item());
  let sent=JSON.parse(wire.mock.calls.at(-1)![1]!.body as string).writes;
  expect(sent.map((w:any)=>(w.update?.name??w.delete).split("/documents/")[1])).toEqual(["boards/shared/items/a","boards/shared","connectorOverviews/shared"]);
  expect(sent[0].currentDocument).toEqual({exists:false});
  expect(sent[1].currentDocument).toEqual({updateTime:"v1"});
  expect(sent[2].update.fields.total).toEqual({integerValue:"1"});
  expect(sent[2].currentDocument).toEqual({updateTime:"v1"});
  const summary={...emptyOverview(),ready:true,phase:"done"};overviewContribution(summary as any,"items",item(),1);
  records.set("connectorOverviews/shared",summary);records.set("boards/shared/items/a",item());
  await db.removeWithAudit("boards/shared/items/a","boards/shared/activities/a",{text:"Exclusão"});
  sent=JSON.parse(wire.mock.calls.at(-1)![1]!.body as string).writes;
  expect(sent[0]).toMatchObject({delete:db.name("boards/shared/items/a"),currentDocument:{updateTime:"v1"}});
  expect(sent.at(-1).update.fields.total).toEqual({integerValue:"0"});
  wire.mockRejectedValue(new HttpError(409,"Conflito"));
  await expect(db.commit([{path:"boards/shared/items/a",data:item()}])).rejects.toMatchObject({status:409});
});
it("preparação é paginada, restrita à mesa e reinicia se uma gravação invalidou o resumo",async()=>{
  vi.spyOn(db,"scan").mockImplementation(async(path,n,after)=>{
    expect(n).toBe(50);expect(after).toBe("");
    return (path==="proposals"?[{id:"p",boardId:"shared",state:"pending",createdAt:"2026-12-21"}]:[item()]) as any;
  });
  const commit=vi.spyOn(db,"commit").mockImplementation(async writes=>{for(const w of writes)records.set(w.path,structuredClone(w.data));});
  const path="/boards/shared/connector-overview/prepare",req=new Request("https://test"+path,{method:"POST"});
  await expect(rebuildOverview(req,db,{...actor,member:{...actor.member,role:"member"}},path)).rejects.toMatchObject({status:403});
  let response:any=await(await rebuildOverview(req,db,actor,path))!.json();
  expect(response).toMatchObject({ready:false,phase:"proposals",processed:1});
  const invalidated=(await overviewWrites(db,[{path:"boards/shared/items/b",data:item("b")}]))[0].data;
  expect(invalidated.dirty).toBe(true);records.set("connectorOverviews/shared",invalidated);
  response=await(await rebuildOverview(req,db,actor,path))!.json();
  expect(response.phase).toBe("proposals");
  response=await(await rebuildOverview(req,db,actor,path))!.json();
  expect(response.ready).toBe(true);
  expect(records.get("connectorOverviews/shared")).toMatchObject({total:1,pending:{"2026-12-21":1},dirty:false});
  expect(commit).toHaveBeenCalledTimes(3);
});
it("quadros novos começam prontos e quadros antigos ficam explicitamente pendentes",async()=>{
  expect((await overviewWrites(db,[{path:"boards/new",data:{id:"new"}}]))[0].data.ready).toBe(true);
  expect((await overviewWrites(db,[{path:"boards/shared/items/a",data:item()}]))[0].data).toMatchObject({ready:false,dirty:true});
});
it("feed acompanha a mesma gravação atômica sem consultar ou criar coleção de eventos", async () => {
  records.set("connectorOverviews/shared", { ...emptyOverview(), ready: true });
  const source = { id: "p", boardId: "shared", itemId: "a", state: "pending", department: "Esportes", createdAt: "2026-12-27T12:00:00Z" };
  records.set("proposals/p", source);
  const writes = await overviewWrites(db, [ { path: "proposals/p", data: { ...source, state: "approved" } }, { path: "boards/shared/items/a", data: item() } ]);
  expect(writes).toHaveLength(1);
  expect(writes[0].path).toBe("connectorOverviews/shared");
  expect(writes[0].data.events).toMatchObject([{ sequence: 1, type: "proposal.approved", proposalId: "p", itemId: "a" }, { sequence: 2, type: "item.changed", itemId: "a" }]);
  expect(vi.mocked(db.versionedMany).mock.calls).toHaveLength(3);
  expect(JSON.stringify(writes[0].data)).not.toContain("Não copiar notas");
});
