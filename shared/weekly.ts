import { actionDepartments } from "./meetings";
import { localDate, overdue, visibleItems, type Activity, type Board, type Item } from "./model";
export const firstWeeklyStart="2027-01-01T03:00:00.000Z";
export function mayCloseWeek(time:Date) {
  const local=new Intl.DateTimeFormat("en-GB",{timeZone:"America/Sao_Paulo",weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(time);
  const part=(key:string)=>local.find(p=>p.type===key)?.value??"";
  return localDate(time)>="2027-01-08"&&part("weekday")==="Fri"&&`${part("hour")}:${part("minute")}`>="17:30";
}
export type ItemSnapshot=Pick<Item,"id"|"name"|"status"|"due"|"department"|"updatedAt"|"deleted"|"archived">;
export const itemSnapshot=(i:Item):ItemSnapshot=>({id:i.id,name:i.name,status:i.status,due:i.due,department:i.department??"",updatedAt:i.updatedAt,deleted:i.deleted,archived:i.archived});
export function weeklyMarkdown(boards:Board[],items:Item[],activities:Activity[],since:string,through:string,scope:readonly string[]=actionDepartments) {
  const current=visibleItems(items),date=new Date(through),today=localDate(date),end=localDate(new Date(date.getTime()+7*86400000));
  const events=activities.filter(a=>Date.parse(a.createdAt)>Date.parse(since)&&Date.parse(a.createdAt)<=Date.parse(through));
  const lastMovement=new Map<string,number>();
  for(const event of activities.filter(a=>Date.parse(a.createdAt)<=date.getTime())){const key=event.boardId+"/"+event.itemId;lastMovement.set(key,Math.max(lastMovement.get(key)??0,Date.parse(event.createdAt)));}
  const groups=[...scope,"Diretoria a definir"];
  const department=(i:Pick<Item,"department"|"boardId">)=>actionDepartments.find(d=>d===(i.department||boards.find(b=>b.id===i.boardId)?.department))??"Diretoria a definir";
  const lines=["# Resumo semanal",`Período: ${since} → ${through} · America/Sao_Paulo`,"Diretorias entregam até sexta 17h; mesa compila a partir de 17h30. Sem envio automático.",""];
  for(const group of groups) {
    const rows=current.filter(i=>department(i)===group), changes=events.filter(a=>{
      const state=a.after??a.before;return department({boardId:a.boardId,department:state?.department??boards.find(b=>b.id===a.boardId)?.department??""})===group;
    });
    lines.push(`## ${group}`);
    if(!changes.length)lines.push("Sem movimentação nesta semana.");
    const created=new Map<string,string>(),done=new Map<string,string>();
    for(const event of changes) {
      const i=items.find(i=>i.id===event.itemId&&i.boardId===event.boardId),name=event.after?.name??i?.name??"Item indisponível",key=event.boardId+"/"+event.itemId;
      if(event.changeKind==="created"||event.text==="Item criado")created.set(key,name);
      if((event.after?.status==="Feito"&&event.before?.status!=="Feito")||/Item atualizado: .+ → Feito$/.test(event.text))done.set(key,name);
    }
    const list=(label:string,values:string[])=>lines.push(`- ${label}: ${values.length?values.join("; "):"nenhum registrado"}`);
    list("Criados",[...created.values()]);list("Concluídos no histórico",[...done.values()]);
    list("Atrasados no fechamento",rows.filter(i=>overdue(i,today)).map(i=>i.name));
    list("Parados há mais de 7 dias",rows.filter(i=>i.status!=="Feito"&&Math.max(Date.parse(i.updatedAt),lastMovement.get(i.boardId+"/"+i.id)??0)<date.getTime()-7*86400000).map(i=>i.name));
    if(changes.length)list("Itens com movimentação registrada",[...new Set(changes.map(a=>a.after?.name??items.find(i=>i.id===a.itemId&&i.boardId===a.boardId)?.name??"Item indisponível"))]);
    list("Próximos prazos",rows.filter(i=>i.status!=="Feito"&&i.due&&i.due>=today&&i.due<=end).sort((a,b)=>a.due.localeCompare(b.due)).map(i=>`${i.name} (${i.due})`));
    list("Sem status/prazo",rows.filter(i=>!i.status||!i.due).map(i=>`${i.name} (${!i.status?"sem status; ":""}${!i.due?"prazo a definir":""})`));
    if(changes.some(a=>!a.after))lines.push("Histórico legado sem valores completos: somente eventos explícitos foram contados; não há reconstrução presumida do progresso.");
    lines.push("");
  }
  return lines.join("\n");
}
