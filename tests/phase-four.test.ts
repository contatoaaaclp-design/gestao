import{beforeEach,afterEach,expect,it,vi}from"vitest";
import{readFile}from"node:fs/promises";
import{marineBoards}from"../shared/marine";
import{localDate,type Board}from"../shared/model";
import{officeInput,officeTransition,materialUrl,type Office}from"../shared/institutional";
import{DB,HttpError,type Env}from"../worker/db";
import{institutionalRoute}from"../worker/institutional";
import{discoveryPage}from"../worker/discovery";
import{scanDeadlines}from"../worker/scheduler";
import{officePdf}from"../src/office-pdf";
import{boardBackupKinds,protectedBackupKinds,backupSafe}from"../shared/backup";
import{restoreBackup}from"../scripts/restore";
const mesa:any={uid:"mesa",connector:false,scopes:[],boardIds:[],member:{id:"mesa",role:"admin",active:true,name:"Mesa"}},member:any={...mesa,uid:"marketing",member:{id:"marketing",role:"member",active:true,name:"Marketing",department:"Marketing",teamIds:["dir-marketing"]}};
let boards:Board[],db:DB,records:Map<string,any>,versions:Map<string,number>;
const board=()=>boards.find(b=>b.id.endsWith("dir-marketing"))!,base=()=>`/boards/${board().id}/institutional`,request=(path:string,body?:unknown,method="PUT")=>new Request("https://app"+path,{method,body:body===undefined?undefined:JSON.stringify(body)});
const route=async(path:string,body?:unknown,method="PUT",actor=mesa):Promise<any>=>(await institutionalRoute(request(path,body,method),db,actor,path))!;
const collection=(path:string)=>[...records].filter(([p])=>p.startsWith(path+"/")&&!p.slice(path.length+1).includes("/")).map(([,v])=>structuredClone(v));
beforeEach(()=>{boards=marineBoards("2026-12-22T12:00:00Z");records=new Map(boards.map(b=>[`boards/${b.id}`,b]));records.set("members/mesa",mesa.member);versions=new Map();db=new DB({}as Env);
 vi.spyOn(db,"get").mockImplementation(async p=>structuredClone(records.get(p)??null));vi.spyOn(db,"versioned").mockImplementation(async p=>records.has(p)?{data:structuredClone(records.get(p)),updateTime:String(versions.get(p)??0)}:null);
 vi.spyOn(db,"set").mockImplementation(async(p,v)=>{records.set(p,structuredClone(v));});vi.spyOn(db,"scan").mockImplementation(async(p,n,after="")=>collection(p).sort((a,b)=>a.id.localeCompare(b.id)).filter(x=>x.id>after).slice(0,n));vi.spyOn(db,"list").mockImplementation(async(p,n=100)=>collection(p).slice(0,n));
 vi.spyOn(db,"commit").mockImplementation(async writes=>{for(const w of writes)if((w.create&&records.has(w.path))||(w.updateTime!==undefined&&w.updateTime!==String(versions.get(w.path)??0)))throw new HttpError(409,"Conflito");expect(new Set(writes.map(w=>w.path)).size).toBe(writes.length);for(const w of writes){records.set(w.path,structuredClone(w.data));versions.set(w.path,(versions.get(w.path)??0)+1);}});
});afterEach(()=>vi.restoreAllMocks());
const office=()=>({recipient:"Destinatário de teste",subject:"Assunto de teste",body:"Texto conferido de teste.",issuedOn:"2027-01-10",city:"São Vicente",signatoryName:"",signatoryRole:"",status:"rascunho"as const,protocolDate:"",responseDue:"",reminderUserId:""});
async function startCounter(){await route("/office-counters/2027",{next:4,legacyReviewed:true});}
it("QR de material só contém link autenticado e ficha nega diretoria alheia e conector",async()=>{
 const p=base()+"/materials/material";await route(p,{data:{name:"Caixa de teste",unit:"caixa",location:"Galpão",condition:"a conferir",notes:""}},"PUT",member);
 expect(materialUrl("https://farol.aaaclp.com",board().id,"material")).toBe(`https://farol.aaaclp.com/app?board=${board().id}&material=material`);
 expect((await(await route(p,undefined,"GET",member)).json()).name).toBe("Caixa de teste");await expect(route(p,undefined,"GET",{...member,member:{...member.member,teamIds:["dir-eventos"],department:"Eventos"}})).rejects.toMatchObject({status:403});await expect(route(p,undefined,"GET",{...mesa,connector:true})).rejects.toMatchObject({status:403});
});
it("empréstimo e devolução preservam responsável/data/local e recusam duas saídas concorrentes",async()=>{
 const p=base()+"/materials/material",data={name:"Bola de teste",unit:"item",location:"Galpão",condition:"",notes:""};const created=await(await route(p,{data})).json(),move={responsible:"Pessoa de teste",date:"2027-01-10",location:"Quadra de teste",notes:"Conferido"};
 const attempts=await Promise.allSettled([1,2].map(()=>route(p+"/loan",{data:move,expectedUpdatedAt:created.updatedAt},"POST")));expect(attempts.filter(x=>x.status==="fulfilled")).toHaveLength(1);
 const loan=await(await route(p,undefined,"GET")).json();expect(loan.loan.responsible).toBe("Pessoa de teste");await expect(route(p+"/return",{data:{...move,date:"2027-01-09"},expectedUpdatedAt:loan.updatedAt},"POST")).rejects.toMatchObject({status:400});
 await route(p+"/return",{data:{...move,date:"2027-01-11",location:"Galpão"},expectedUpdatedAt:loan.updatedAt},"POST");const returned=await(await route(p,undefined,"GET")).json();expect(returned.loan).toBeUndefined();expect(returned.history.map((h:any)=>h.action)).toEqual(["empréstimo","devolução"]);expect(returned.history.every((h:any)=>h.by==="mesa"&&h.responsible==="Pessoa de teste")).toBe(true);
});
it("exige conferência legada e números anuais não se repetem após cancelar",async()=>{
 const p=base()+"/offices/first";await expect(route(p,{data:office()})).rejects.toMatchObject({status:400});expect(collection(`boards/${board().id}/offices`)).toHaveLength(0);await startCounter();let first=await(await route(p,{data:office()})).json();expect(first.number).toBe(4);
 first=await(await route(p,{data:{...office(),status:"cancelado"},expectedUpdatedAt:first.updatedAt})).json();expect(first.number).toBe(4);expect((await(await route(base()+"/offices/second",{data:office()})).json()).number).toBe(5);await expect(route("/office-counters/2027",{next:4,expectedNext:6,legacyReviewed:true})).rejects.toMatchObject({status:409});await expect(route(p,{data:office(),expectedUpdatedAt:first.updatedAt})).rejects.toMatchObject({status:400});
});
it("disputa de numeração é atômica e só a mesa emite; conteúdo enviado fica preservado",async()=>{
 await startCounter();await expect(route(base()+"/offices/member",{data:office()},"PUT",member)).rejects.toMatchObject({status:403});const attempts=await Promise.allSettled(["one","two"].map(id=>route(base()+"/offices/"+id,{data:office()})));expect(attempts.filter(x=>x.status==="fulfilled")).toHaveLength(1);expect(records.get("officeCounters/2027").next).toBe(5);expect(collection(`boards/${board().id}/offices`)).toHaveLength(1);
 const prior=collection(`boards/${board().id}/offices`)[0],input={...office(),signatoryName:"Pessoa de teste",signatoryRole:"Cargo de teste",status:"enviado"};await route(base()+"/offices/"+prior.id,{data:input,expectedUpdatedAt:prior.updatedAt});const sent=collection(`boards/${board().id}/offices`)[0];await expect(route(base()+"/offices/"+sent.id,{data:{...input,body:"Outro texto"},expectedUpdatedAt:sent.updatedAt})).rejects.toMatchObject({status:400});
});
it("protocolo e lembrete exigem data/conta explícitas e reutilizam scanner sem automação",async()=>{
 const draft={...office(),id:"a",boardId:board().id,number:1,year:2027,updatedAt:"",createdBy:"mesa"}as Office;expect(()=>officeTransition(draft,{...office(),status:"enviado"})).toThrow();expect(()=>officeTransition({...draft,status:"enviado"},{...office(),status:"protocolado",signatoryName:"Pessoa",signatoryRole:"Cargo"})).toThrow();
 await startCounter();const p=base()+"/offices/reminder",created=await(await route(p,{data:office()})).json();const input={...office(),status:"enviado",signatoryName:"Pessoa",signatoryRole:"Cargo",responseDue:localDate(),reminderUserId:"mesa"};await route(p,{data:input,expectedUpdatedAt:created.updatedAt});
 // Isolate one scanner page; board IDs need not start with Marine for letter reminders.
 const b=board();vi.mocked(db.scan).mockImplementation(async(p,n,after="")=>p==="boards"?(after?[]:[b]):collection(p).filter(x=>x.id>after).slice(0,n));await scanDeadlines(db);const notices=collection("notifications");expect(notices).toHaveLength(1);expect(notices[0].userId).toBe("mesa");expect(notices[0].text).toContain("Prazo hoje");expect(db.list).not.toHaveBeenCalled();await db.set("scheduler/deadlines",{});await scanDeadlines(db);expect(collection("notifications")).toHaveLength(1);
});
it("retrospectiva encerra o evento sem concluir tarefas e busca continua filtrada por acesso",async()=>{
 const event=boards.find(b=>b.id.endsWith("copa-unesp"))!,p=`/boards/${event.id}/institutional/retrospective`,data={suppliers:"Fornecedor Testemunho",pricesPaid:"R$ 10,00 conferidos no teste",contacts:"Contato de teste",worked:"Logística",didNotWork:"Fila",attachmentItemId:""};
 await expect(route(p,{data,closeEvent:true,reviewed:false})).rejects.toMatchObject({status:400});const result=await(await route(p,{data,closeEvent:true,reviewed:true})).json();expect(result.closedBy).toBe("mesa");expect(records.get(`boards/${event.id}`)).toMatchObject({eventClosed:true,readOnly:true,formEnabled:false});await expect(route(`/boards/${event.id}/institutional/materials/a`,{data:{name:"Material",unit:"item",location:"Galpão",condition:"",notes:""}})).rejects.toMatchObject({status:403});
 const cursor=btoa(JSON.stringify({boardId:event.id,boardAfter:"",after:""})),url=new URL("https://app/search?q=Testemunho&cursor="+encodeURIComponent(cursor));expect((await discoveryPage(db,mesa,url)).items).toHaveLength(1);records.set(`boards/${event.id}`,{...records.get(`boards/${event.id}`),accessPolicy:"mesa",archived:true});expect((await discoveryPage(db,mesa,url)).items).toHaveLength(1);expect((await discoveryPage(db,member,url)).items).toHaveLength(0);expect(collection(`boards/${event.id}/items`).some(i=>i.status==="Feito")).toBe(false);
});
it("backup restaura fichas, números e retrospectivas em destino vazio",async()=>{
 await startCounter();await route(base()+"/offices/a",{data:office()});const b=board(),backup=backupSafe({version:1,boards:[b],collections:{[b.id]:Object.fromEntries(boardBackupKinds.map(kind=>[kind,collection(`boards/${b.id}/${kind}`)]))},protectedCollections:{officeCounters:collection("officeCounters")}});expect(boardBackupKinds).toEqual(expect.arrayContaining(["materials","offices","retrospective"]));expect(protectedBackupKinds).toContain("officeCounters");records.clear();versions.clear();await restoreBackup(db,backup);expect(records.get("officeCounters/2027").next).toBe(5);expect(collection(`boards/${b.id}/offices`)[0].number).toBe(4);await expect(route(base()+"/offices/new",{data:office()})).rejects.toMatchObject({status:400});await route("/office-counters/2027",{next:7,expectedNext:5,legacyReviewed:true});expect((await(await route(base()+"/offices/new",{data:office()})).json()).number).toBe(7);
});
it("PDF local preserva timbre, número e texto longo em múltiplas páginas",async()=>{
 const crest="data:image/png;base64,"+(await readFile("public/letterhead/aaaclp.png")).toString("base64"),institute="data:image/png;base64,"+(await readFile("public/letterhead/ib-clp.png")).toString("base64"),record={...office(),body:Array.from({length:45},(_,i)=>`Parágrafo ${i+1}: texto de teste para conferir paginação, margens e memória institucional da associação.`).join("\n"),id:"sample",boardId:board().id,number:4,year:2027,updatedAt:"",createdBy:"mesa"}as Office,doc=await officePdf(record,{crest,institute});expect(doc.getNumberOfPages()).toBeGreaterThan(1);expect(doc.output()).toContain("004/2027");expect(doc.output()).toContain("RASCUNHO");expect(officeInput.safeParse({...office(),issuedOn:""}).success).toBe(false);
});
