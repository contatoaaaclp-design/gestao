import { beforeEach,afterEach,expect,it,vi } from "vitest";
import { extractMeetingActions } from "../shared/meetings";
import { mayCloseWeek,weeklyMarkdown,itemSnapshot } from "../shared/weekly";
import { marineBoards } from "../shared/marine";
import { newItem,type Board,type Item } from "../shared/model";
import { meetingsRoute } from "../worker/meetings";
import { weeklyRoute } from "../worker/weekly";
import { DB,HttpError,type Env } from "../worker/db";
const mesa:any={uid:"mesa",connector:false,member:{id:"mesa",role:"admin",name:"Mesa",active:true}};
let db:DB,records:Map<string,any>,boards:Board[];
const source=()=>boards.find(b=>b.id==="marine-2027-atas")!;
const target=(department="Esportes")=>boards.find(b=>b.accessPolicy==="department"&&b.department===department)!;
const request=(path:string,input:unknown)=>new Request("https://app"+path,{method:"POST",body:JSON.stringify(input)});
beforeEach(()=>{boards=marineBoards("2026-12-22T12:00:00Z");records=new Map(boards.map(b=>[`boards/${b.id}`,b]));db=new DB({}as Env);const item={...newItem(source().id,"Ata real",source().groups[0]),id:"ata",description:"[Esportes]\n- Consultar quadra",updatedAt:"2026-12-22T12:00:00Z"};records.set(`boards/${source().id}/items/ata`,item);
  vi.spyOn(db,"get").mockImplementation(async p=>structuredClone(records.get(p)??null));vi.spyOn(db,"versioned").mockImplementation(async p=>records.has(p)?{data:structuredClone(records.get(p)),updateTime:"v1"}:null);vi.spyOn(db,"commit").mockImplementation(async writes=>{if(writes.some(w=>w.create&&records.has(w.path)))throw new HttpError(409,"Conflito");expect(new Set(writes.map(w=>w.path)).size).toBe(writes.length);for(const w of writes)records.set(w.path,structuredClone(w.data));});
});
afterEach(()=>{vi.restoreAllMocks();vi.useRealTimers();});
const input=()=>({operationId:"1b02c688-7563-4ba7-8e6e-b9faf1d9b946",expectedUpdatedAt:"2026-12-22T12:00:00Z",sourceText:"[Esportes]\n- Consultar quadra",agendaReviewed:true,actions:[{name:"Consultar quadra",department:"Esportes",targetBoardId:target().id,owner:"",responsiblePerson:"",due:""}]});
it("extrai só marcadores/seções e campos explícitos, sem adivinhar datas relativas ou responsável",()=>{
  const result=extractMeetingActions("Ata: terça-feira\n[Esportes]\n- Consultar quadra | Responsável: Ana | Prazo: 10/01/2027\n- Pedir ônibus\n[Eventos]\n- Confirmar local | Prazo: sexta\n# Outros assuntos\n- Rever proposta");
  expect(result[0]).toMatchObject({department:"Esportes",responsiblePerson:"Ana",owner:"",due:"2027-01-10"});expect(result[1]).toMatchObject({responsiblePerson:"",due:""});expect(result[2]).toMatchObject({department:"Eventos",due:"",explicitDue:"sexta"});expect(result[3].department).toBe("");expect(()=>extractMeetingActions("x".repeat(100001))).toThrow();
});
it("confirma lote atômico só para a diretoria dona, preserva vazios e não duplica",async()=>{
  const path=`/boards/${source().id}/items/ata/meeting-actions`;
  expect([...records.keys()].filter(p=>p.startsWith(`boards/${target().id}/items/`))).toHaveLength(0);
  const first:any=await(await meetingsRoute(request(path,input()),db,mesa,path))!.json();
  expect(first.items).toHaveLength(1);const created=records.get(`boards/${target().id}/items/${first.items[0].itemId}`);expect(created).toMatchObject({department:"Esportes",due:"",owner:"",responsiblePerson:"",sourceMeetingId:"ata",sourceBoardId:source().id});expect(db.commit).toHaveBeenCalledTimes(1);
  await meetingsRoute(request(path,input()),db,mesa,path);expect(db.commit).toHaveBeenCalledTimes(1);expect([...records.keys()].filter(p=>p.startsWith("automationEvents/"))).toHaveLength(1);
  await expect(meetingsRoute(request(path,{...input(),actions:[{...input().actions[0],name:"Outra tarefa"}]}),db,mesa,path)).rejects.toMatchObject({status:409});
});
it("recusa lote inteiro se não revisado, destino alheio, fonte alterada ou conector",async()=>{
  const path=`/boards/${source().id}/items/ata/meeting-actions`;
  await expect(meetingsRoute(request(path,{...input(),agendaReviewed:false}),db,mesa,path)).rejects.toThrow();
  await expect(meetingsRoute(request(path,{...input(),actions:[{...input().actions[0],targetBoardId:target("Eventos").id}]}),db,mesa,path)).rejects.toMatchObject({status:400});
  await expect(meetingsRoute(request(path,{...input(),expectedUpdatedAt:"old"}),db,mesa,path)).rejects.toMatchObject({status:409});
  await expect(meetingsRoute(request(path,input()),db,{...mesa,connector:true},path)).rejects.toMatchObject({status:403});expect(db.commit).not.toHaveBeenCalled();
});
it("diff conta criação/conclusão no histórico, atraso/parado corretos e diretoria sem movimento",()=>{
  const a={...newItem(target().id,"Concluída"),id:"a",status:"Feito",department:"Esportes",due:"",updatedAt:"2027-01-08T12:00:00Z"}as Item;
  const b={...newItem(target().id,"Parada e vencida"),id:"b",department:"Esportes",due:"2027-01-07",updatedAt:"2026-12-01T12:00:00Z"};
  const activities:any[]=[{id:"create",boardId:a.boardId,itemId:a.id,changeKind:"created",after:itemSnapshot({...a,status:"Não iniciado"}),text:"Criado",author:"Mesa",createdAt:"2027-01-05T12:00:00Z"},{id:"done",boardId:a.boardId,itemId:a.id,before:itemSnapshot({...a,status:"Em andamento"}),after:itemSnapshot(a),text:"Atualizado",createdAt:"2027-01-06T12:00:00Z"}];
  const text=weeklyMarkdown(boards,[a,b],activities,"2027-01-01T03:00:00Z","2027-01-08T20:30:00Z");
  expect(text).toContain("Criados: Concluída");expect(text).toContain("Concluídos no histórico: Concluída");expect(text).toContain("Atrasados no fechamento: Parada e vencida");expect(text).toContain("Parados há mais de 7 dias: Parada e vencida");expect(text).toContain("## Eventos\nSem movimentação nesta semana.");expect(text).toContain("prazo a definir");
  expect(weeklyMarkdown(boards,[a],activities,"2027-01-01T03:00:00Z","2027-01-08T20:30:00Z",["Esportes"])).not.toContain("## Eventos");
});
it("fechamento respeita sexta 17h30 em São Paulo, primeiro 08/01 e feriados indicados",async()=>{
  for(const date of ["2026-12-25T20:30:00Z","2027-01-01T20:30:00Z","2027-01-08T20:29:00Z","2027-01-09T20:30:00Z"])expect(mayCloseWeek(new Date(date))).toBe(false);
  expect(mayCloseWeek(new Date("2027-01-08T20:30:00Z"))).toBe(true);
  vi.useFakeTimers();vi.setSystemTime(new Date("2027-01-08T20:31:00Z"));
  await weeklyRoute(request("/weekly-closure",{expectedClosedAt:"2027-01-01T03:00:00.000Z",through:"2027-01-08T20:30:00.000Z",reviewed:true}),db,mesa,"/weekly-closure");
  expect(records.get("weeklyClosures/latest").closedAt).toBe("2027-01-08T20:30:00.000Z");
  await expect(weeklyRoute(request("/weekly-closure",{expectedClosedAt:"2027-01-01T03:00:00.000Z",through:"2027-01-08T20:30:00.000Z",reviewed:true}),db,mesa,"/weekly-closure")).rejects.toMatchObject({status:409});
});
it("histórico semanal pagina pelo período com teto de 100 e revalida acesso ao Financeiro",async()=>{
  vi.spyOn(db,"queryPage").mockResolvedValue({items:[],next:""});
  const path=`/boards/${target().id}/weekly-changes`,url="https://app"+path+"?since=2026-12-01T00:00:00Z&through=2026-12-02T00:00:00Z";
  await weeklyRoute(new Request(url),db,mesa,path);expect(db.queryPage).toHaveBeenCalledWith(`boards/${target().id}/activities`,expect.arrayContaining([{field:"createdAt",op:"GREATER_THAN",value:"2026-12-01T00:00:00Z"}]),100,"");
  const financial=boards.find(b=>b.accessPolicy==="mesa")!;await expect(weeklyRoute(new Request(url.replace(target().id,financial.id)),db,{...mesa,uid:"sports",member:{id:"sports",role:"member",active:true,teamIds:["dir-esportes"]}},`/boards/${financial.id}/weekly-changes`)).rejects.toMatchObject({status:403});
});
