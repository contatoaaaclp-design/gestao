import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { newItem, type Board, type Item } from "../shared/model";
import { widgetData } from "../shared/dashboard";
import { mapLink, locationText } from "../shared/location";
import { parseColumnCsv, validateColumnValues } from "../shared/columns";
import { museInputForBoard } from "../shared/muse";
import { reschedulePlan } from "../shared/dependencies";
import { statementBalance } from "../shared/finance";
import { dashboardRoute } from "../worker/dashboard";
import { dependenciesRoute } from "../worker/dependencies";
import { guestRoute, publicGuest } from "../worker/guest";
import { automate, saveChild } from "../worker/operations";
import { DB, HttpError, type Env } from "../worker/db";
import { clearOffline, offlineKey, pruneOffline, readOffline, saveOffline } from "../src/offline-cache";
import { backupSafe, boardBackupKinds, protectedBackupKinds } from "../shared/backup";
import { restoreBackup } from "../scripts/restore";
const board:Board={id:"copa",name:"Copa",description:"",module:"work",color:"#176b83",workspace:"Marine",groups:["Novos"],columns:[{id:"place",name:"Local",type:"location"}],accessPolicy:"shared",visibility:"team",memberIds:[],createdAt:"2026-12-01",updatedAt:"2026-12-22"};
const mesa:any={uid:"mesa",connector:false,scopes:[],boardIds:[],member:{id:"mesa",name:"Mesa",role:"admin",active:true,teamIds:[]}};
const director:any={...mesa,uid:"esportes",member:{...mesa.member,id:"esportes",role:"member",department:"Esportes",teamIds:["dir-esportes"]}};
const item=(id:string,dependencies:string[]=[],due="2027-09-01"):Item=>({...newItem("copa",id),id,start:"2027-08-31",due,dependencies,updatedAt:"2026-12-22T12:00:00Z"});
let db:DB, records:Map<string,any>, versions:Map<string,number>;
const rows=(path:string)=>[...records].filter(([key])=>key.startsWith(path+"/")&&!key.slice(path.length+1).includes("/")).map(([,v])=>structuredClone(v));
beforeEach(()=>{
  records=new Map([["boards/copa",structuredClone(board)],["members/mesa",structuredClone(mesa.member)],["members/esportes",structuredClone(director.member)]]);versions=new Map();db=new DB({APP_ORIGIN:"https://farol.test"} as Env);
  vi.spyOn(db,"get").mockImplementation(async p=>{db.requestCount++;return structuredClone(records.get(p)??null);});
  vi.spyOn(db,"versioned").mockImplementation(async p=>{db.requestCount++;return records.has(p)?{data:structuredClone(records.get(p)),updateTime:String(versions.get(p)??0)}:null;});
  vi.spyOn(db,"list").mockImplementation(async(p,n=100)=>{db.requestCount++;return rows(p).slice(0,n);});
  vi.spyOn(db,"page").mockImplementation(async(p,n=100)=>{db.requestCount++;return {items:rows(p).slice(0,n),nextPageToken:""};});
  vi.spyOn(db,"versionedPage").mockImplementation(async p=>{db.requestCount++;return {items:rows(p).map(data=>({data,updateTime:String(versions.get(p+"/"+data.id)??0)})),nextPageToken:""};});
  vi.spyOn(db,"set").mockImplementation(async(p,data)=>{db.requestCount++;records.set(p,structuredClone(data));versions.set(p,(versions.get(p)??0)+1);});
  vi.spyOn(db,"commit").mockImplementation(async writes=>{
    db.requestCount++;
    for(const w of writes) if((w.create&&records.has(w.path))||(w.updateTime!==undefined&&w.updateTime!==String(versions.get(w.path)??0)))throw new HttpError(409,"Conflito");
    expect(new Set(writes.map(w=>w.path)).size).toBe(writes.length);
    for(const w of writes){records.set(w.path,structuredClone(w.data));versions.set(w.path,(versions.get(w.path)??0)+1);}
  });
});
afterEach(()=>vi.restoreAllMocks());
const request=(path:string,input:unknown,method="POST")=>new Request("https://farol.test"+path,{method,body:JSON.stringify(input)});

it("painel conta só itens ativos do quadro, usa São Paulo e não inventa atribuições",()=>{
  const rows=[{...item("hoje"),due:"2027-01-07",status:"Em andamento" as const},{...item("sem-data"),due:"",start:"",owner:"",department:"",updatedAt:"2026-12-01"},{...item("feito"),status:"Feito" as const},{...item("fora"),boardId:"financeiro"},{...item("apagado"),deleted:true}];
  const time=new Date("2027-01-08T01:00:00Z");
  expect((widgetData(board,rows,"due",time) as Item[]).map(i=>i.id)).toEqual(["hoje"]);
  expect((widgetData(board,rows,"idle",time) as Item[]).map(i=>i.id)).toContain("sem-data");
  expect(widgetData(board,rows,"department",time)).toEqual({"Diretoria a definir":2});
  expect(widgetData(board,rows,"status",time)).toEqual({"Em andamento":1,"Não iniciado":1,"Feito":1});
});
it("preferências são individuais e removem widgets sem permissão, inclusive Financeiro",async()=>{
  const finance={...board,id:"marine-financeiro",accessPolicy:"mesa",visibility:"private"};records.set("boards/marine-financeiro",finance);
  const widget={id:"w",boardId:"marine-financeiro",kind:"balance"};
  await dashboardRoute(request("/dashboard",{widgets:[widget]},"PUT"),db,mesa,"/dashboard");
  records.set("dashboardPreferences/esportes",{widgets:[widget,{id:"own",boardId:"copa",kind:"due"}]});
  const result:any=await (await dashboardRoute(new Request("https://farol.test/dashboard"),db,director,"/dashboard"))!.json();
  expect(result.widgets).toEqual([{id:"own",boardId:"copa",kind:"due"}]);
  await expect(dashboardRoute(request("/dashboard",{widgets:[widget]},"PUT"),db,director,"/dashboard")).rejects.toMatchObject({status:403});
  expect(records.get("dashboardPreferences/mesa").widgets).toEqual([widget]);
});
it("localização valida coordenadas e mantém CSV, mapa e proposta Muse",()=>{
  const value=JSON.stringify({name:"Ginásio",address:"São Vicente",latitude:-23.96,longitude:-46.39});
  expect(mapLink(value)).toContain("openstreetmap.org/search?query=-23.96%2C-46.39");
  expect(locationText(value)).toContain("São Vicente");
  expect(parseColumnCsv(board.columns[0],value)).toBe(value);
  expect(museInputForBoard(board,true).safeParse({values:{place:value}}).success).toBe(true);
  for(const invalid of ['{"name":"X","address":"","latitude":91,"longitude":0}','{"name":"X","address":"","latitude":1}','{"name":"X","address":"","url":"javascript:bad"}']) expect(()=>validateColumnValues(board,{place:invalid})).toThrow();
});
it("reprograma diamante uma vez, mantém vazios e recusa ciclos",()=>{
  const rows=[item("a"),item("b",["a"]),item("c",["a"]),{...item("d",["b","c"]),start:"",due:"2027-09-04"},{...item("sem",["a"]),start:"",due:""}];
  const plan=reschedulePlan(rows,"a","2027-09-03");
  expect(plan).toHaveLength(3);expect(plan.find(c=>c.id==="d")).toMatchObject({start:"",due:"2027-09-06"});
  expect(()=>reschedulePlan([{...item("a"),dependencies:["b"]},item("b",["a"])],"a","2027-09-04")).toThrow(/circular/);
});
it("prévia não grava; confirmação altera cadeia e histórico atomicamente, com conflito",async()=>{
  for(const i of [item("a"),item("b",["a"])])records.set(`boards/copa/items/${i.id}`,i);
  const input={itemId:"a",item:{...item("a"),due:"2027-09-03"},expectedUpdatedAt:item("a").updatedAt};
  const path="/boards/copa/reschedule";
  const preview:any=await (await dependenciesRoute(request(path,input),db,mesa,path))!.json();
  expect(db.commit).not.toHaveBeenCalled();expect(preview.changes[0].due).toBe("2027-09-03");
  await expect(dependenciesRoute(request(path,{...input,apply:true,revision:5}),db,mesa,path)).rejects.toMatchObject({status:409});
  expect(records.get("boards/copa/items/b").due).toBe("2027-09-01");
  await dependenciesRoute(request(path,{...input,apply:true,revision:preview.revision}),db,mesa,path);
  expect(db.commit).toHaveBeenCalledTimes(1);expect(records.get("boards/copa/items/b").due).toBe("2027-09-03");expect(rows("boards/copa/activities").some(a=>a.text.includes("Reprogramação confirmada"))).toBe(true);
});
it("duas etapas executam uma vez, notificam a mesa e deixam histórico como automação",async()=>{
  const original={...item("a"),status:"Feito" as const};records.set("boards/copa/items/a",original);
  const rule:any={id:"recipe",boardId:"copa",name:"Concluiu",trigger:"status",condition:"Feito",enabled:true,action:"notify",value:"x",createdBy:"mesa",actions:[{type:"notify",recipient:"mesa",text:"Concluído"},{type:"create",boardId:"copa",name:"Revisar entrega"}]};records.set("boards/copa/automations/recipe",rule);
  await automate(db,board,original,{status:"Em andamento"});
  db.requestCount=0;
  await automate(db,board,original,{status:"Em andamento"});
  expect(rows("boards/copa/items")).toHaveLength(2);expect(rows("notifications")).toHaveLength(1);expect(rows("automationRuns")).toHaveLength(1);expect(rows("proposals")).toHaveLength(0);
  expect(rows("boards/copa/activities")).toHaveLength(2);expect(rows("boards/copa/activities").every(a=>a.author==="Automação")).toBe(true);
});
it("3 etapas criam e definem prazo explícito sem inventar responsável",async()=>{
  const original=item("a");records.set("boards/copa/items/a",original);
  const rule:any={id:"recipe",name:"Criar",trigger:"created",condition:"",enabled:true,createdBy:"mesa",actions:[{type:"notify",recipient:"mesa",text:"Nova demanda"},{type:"create",boardId:"copa",name:"Tarefa definida"},{type:"due",days:3}]};records.set("boards/copa/automations/recipe",rule);
  await automate(db,board,original);
  const created=rows("boards/copa/items").find(i=>i.id!=="a");expect(created.owner).toBe("");expect(created.due).toMatch(/^\d{4}-\d{2}-\d{2}$/);expect(created.start).toBe("");expect(db.requestCount).toBeLessThan(23);
});
it("receita sem acesso ou responsável não grava efeitos parciais e Muse não configura etapas",async()=>{
  const original=item("a");records.set("boards/copa/items/a",original);
  const rule:any={id:"recipe",name:"Sem responsável",trigger:"created",condition:"",enabled:true,createdBy:"mesa",actions:[{type:"status",status:"Feito"},{type:"notify",recipient:"owner",text:"X"}]};records.set("boards/copa/automations/recipe",rule);
  await automate(db,board,original);
  expect(records.get("boards/copa/items/a").status).toBe("Não iniciado");expect(rows("boards/copa/activities")).toHaveLength(0);expect(rows("automationRuns")[0].state).toBe("skipped");
  await expect(saveChild(db,{...mesa,connector:true,scopes:["write"]},board,"automations","new",{...rule,action:"notify",value:"X"})).rejects.toMatchObject({status:403});
});
it("guest exporta somente colunas escolhidas, escapa HTML e revoga imediatamente",async()=>{
  records.set("boards/copa/items/a",{...item("a"),name:'<script>bad</script>',description:"PRIVADO",owner:"PRIVADO",values:{place:""},formResponse:{answers:{cpf:"PRIVADO"}}});
  records.set("boards/copa/attachments/a",{name:"PRIVADO"});
  const path="/boards/copa/guest-views";
  const response=await guestRoute(request(path,{name:"Secretaria",expiresAt:new Date(Date.now()+86400000).toISOString(),columns:["name","due"]}),db,mesa,path);
  const created:any=await response!.json();const secret=created.url.split("/").at(-1);
  const page=await publicGuest(new Request(created.url),db,secret);const html=await page.text();
  expect(html).toContain("&lt;script&gt;");expect(html).not.toContain("PRIVADO");expect(page.headers.get("Cache-Control")).toContain("no-store");expect(rows("boards/copa/guestViews")[0].lastAccessAt).toBeTruthy();
  await guestRoute(new Request("https://farol.test"+path+"/"+created.view.id,{method:"DELETE"}),db,mesa,path+"/"+created.view.id);
  await expect(publicGuest(new Request(created.url),db,secret)).rejects.toMatchObject({status:410});
});
it("guest não aceita anexo/relação, conta diretoria, link expirado ou criador suspenso",async()=>{
  const path="/boards/copa/guest-views", valid={name:"Visão",expiresAt:new Date(Date.now()+86400000).toISOString(),columns:["name"]};
  await expect(guestRoute(request(path,{...valid,columns:["attachments"]}),db,mesa,path)).rejects.toMatchObject({status:400});
  await expect(guestRoute(request(path,valid),db,director,path)).rejects.toMatchObject({status:403});
  records.set("boards/financeiro",{...board,id:"financeiro",accessPolicy:"mesa"});
  await expect(guestRoute(request("/boards/financeiro/guest-views",valid),db,mesa,"/boards/financeiro/guest-views")).rejects.toMatchObject({status:403});
  await expect(guestRoute(request(path,{...valid,expiresAt:"2020-01-01T00:00:00Z"}),db,mesa,path)).rejects.toMatchObject({status:400});
  const created:any=await (await guestRoute(request(path,valid),db,mesa,path))!.json();records.get("members/mesa").active=false;
  await expect(publicGuest(new Request(created.url),db,created.url.split("/").at(-1))).rejects.toMatchObject({status:410});
});
it("saldo usa extrato mais Pix posteriores; não soma saídas e não presume horário ausente",()=>{
  const snapshot={asOf:"2027-01-02T12:00:00Z",balanceCents:1000};
  const entries:any[]=[{direction:"entrada",payment:"Pix",amountCents:500,date:"2027-01-02",receivedAt:"2027-01-02T13:00:00Z"},{direction:"entrada",payment:"Pix",amountCents:50,date:"2027-01-01",receivedAt:"2027-01-01T13:00:00Z"},{direction:"saida",payment:"Pix",amountCents:10,date:"2027-01-02"}];
  expect(statementBalance(snapshot,entries).balance).toBe(1500);expect(statementBalance(null,entries).balance).toBeNull();delete entries[0].receivedAt;expect(statementBalance(snapshot,entries).balance).toBeNull();
});
it("cache offline isola usuário, remove segredos/anexos e some após logout ou perda de acesso",()=>{
  const values=new Map<string,string>();const storage={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v);},removeItem:(k:string)=>{values.delete(k);}} as Storage;
  saveOffline(storage,mesa.member,{...board,formKey:"SECRET",publicForm:{secret:"SECRET"} as any},[{...item("a"),formResponse:{submittedAt:"",answers:{receipt:"SECRET"},labels:{}}}]);
  expect(values.get(offlineKey)).not.toContain("SECRET");expect(readOffline(storage,"other").boards).toHaveLength(0);expect(readOffline(storage,"mesa").boards).toHaveLength(1);
  pruneOffline(storage,mesa.member,[]);expect(readOffline(storage,"mesa").boards).toHaveLength(0);saveOffline(storage,mesa.member,board,[item("a")]);clearOffline(storage);expect(values.has(offlineKey)).toBe(false);
});
it("backup inclui novas coleções sem credencial de link e restaura dados existentes",async()=>{
  expect(boardBackupKinds).toContain("guestViews");expect(boardBackupKinds).toContain("financeSnapshots");expect(protectedBackupKinds).toContain("dashboardPreferences");
  const payload=backupSafe({version:1,boards:[board],collections:{copa:{items:[item("a")],guestViews:[{id:"view",revoked:true}]}},protectedCollections:{dashboardPreferences:[{id:"mesa",widgets:[]}]},token:"SECRET"});
  expect(JSON.stringify(payload)).not.toContain("SECRET");records.clear();await restoreBackup(db,payload);expect(records.has("dashboardPreferences/mesa")).toBe(true);expect(records.has("boards/copa/guestViews/view")).toBe(true);expect(rows("guestLinks")).toHaveLength(0);
});
