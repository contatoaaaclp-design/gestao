import { emailEvent, emailOutbox } from "./email";
import { type Board } from "../shared/model";
import { z } from "zod";
import { firstWeeklyStart, mayCloseWeek } from "../shared/weekly";
import { admin, boardAccess, interactive, type Actor } from "./auth";
import { DB, HttpError, id, now } from "./db";
export async function weeklyRoute(request:Request,db:DB,actor:Actor,path:string) {
  const history=path.match(/^\/boards\/([\w-]+)\/weekly-changes$/);
  if(history) {
    interactive(actor);if(request.method!=="GET")throw new HttpError(405,"Método não permitido.");
    await boardAccess(db,actor,history[1]);const url=new URL(request.url);
    const input=z.object({since:z.iso.datetime(),through:z.iso.datetime()}).parse({since:url.searchParams.get("since"),through:url.searchParams.get("through")});
    if(input.since>input.through||input.through>now())throw new HttpError(400,"Período inválido.");
    return Response.json(await db.queryPage(`boards/${history[1]}/activities`,[{field:"createdAt",op:"GREATER_THAN",value:input.since},{field:"createdAt",op:"LESS_THAN_OR_EQUAL",value:input.through}],100,url.searchParams.get("cursor")??""),{headers:{"Cache-Control":"no-store"}});
  }
  if(path!=="/weekly-closure")return null;interactive(actor);
  if(request.method==="GET"){const latest=await db.get<any>("weeklyClosures/latest");return Response.json({closedAt:latest?.closedAt??firstWeeklyStart,firstClosure:"2027-01-08",timezone:"America/Sao_Paulo",mode:"sob demanda",canClose:mayCloseWeek(new Date())},{headers:{"Cache-Control":"no-store"}});}
  if(request.method==="POST") {
    admin(actor);if(!mayCloseWeek(new Date()))throw new HttpError(400,"Fechamentos a partir de 08/01/2027, sextas após 17h30 de São Paulo. Sem fechamento em 25/12 e 01/01.");
    const input=z.object({expectedClosedAt:z.iso.datetime(),through:z.iso.datetime(),reviewed:z.literal(true),summary:z.string().max(50000).optional()}).strict().parse(await request.json());
    const latest=await db.versioned<any>("weeklyClosures/latest");
    if(input.expectedClosedAt!==(latest?.data.closedAt??firstWeeklyStart)||input.through<=input.expectedClosedAt||input.through>now())throw new HttpError(409,"O fechamento mudou ou o período é inválido. Gere o resumo novamente.");
    const recordId=id(),record={id:recordId,closedAt:input.through,previousClosedAt:input.expectedClosedAt,createdAt:now(),createdBy:actor.uid};
    const summaryBoard = {id:"weekly-closure",name:"Resumo semanal da mesa",accessPolicy:"mesa",memberIds:[],teamIds:[]} as unknown as Board;
    await db.commit([{path:"weeklyClosures/latest",data:{...record,id:"latest"},...(latest?{updateTime:latest.updateTime}:{create:true})},{path:`weeklyClosures/${recordId}`,data:record,create:true},...emailOutbox({...emailEvent(`weekly-${recordId}`,"weekly",summaryBoard,{name:`Fechamento de ${record.previousClosedAt} a ${record.closedAt}`},"Mesa")!,summary:input.summary})]);
    return Response.json(record,{headers:{"Cache-Control":"no-store"}});
  }
  throw new HttpError(405,"Método não permitido.");
}
