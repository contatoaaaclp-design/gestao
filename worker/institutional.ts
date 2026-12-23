import{z}from"zod";
import{materialInput,loanInput,officeInput,officeTransition,retrospectiveInput,type Material,type Office,type Retrospective}from"../shared/institutional";
import type{Board,Member,Item}from"../shared/model";
import{canAccess}from"../shared/model";
import{DB,HttpError,now}from"./db";
import{interactive,admin,boardAccess,boardWrite,type Actor}from"./auth";
import{recordIndex}from"./record-index";
const json=(data:unknown)=>Response.json(data,{headers:{"Cache-Control":"no-store"}});
const mesa=(actor:Actor)=>{admin(actor);if(actor.member.department&&actor.member.department!=="Mesa")throw new HttpError(403,"Operação exclusiva da mesa.");};
export async function institutionalRoute(request:Request,db:DB,actor:Actor,path:string){
 const counter=path.match(/^\/office-counters\/(\d{4})$/);
 if(counter){mesa(actor);const p=`officeCounters/${counter[1]}`,prior=await db.versioned<{id:string;next:number}>(p);if(request.method==="GET")return json(prior?.data??null);
 if(request.method!=="PUT")throw new HttpError(405,"Método não permitido.");const input=z.object({next:z.number().int().min(1).max(999999),legacyReviewed:z.literal(true),expectedNext:z.number().optional()}).strict().parse(await request.json());
 if(prior&&(input.expectedNext!==prior.data.next||input.next<prior.data.next))throw new HttpError(409,"Numeração mudou ou tentativa de reutilizar número. Atualize a conferência.");
 await db.commit([{path:p,data:{id:counter[1],next:input.next,updatedAt:now(),updatedBy:actor.uid,legacyReviewed:true},...(prior?{updateTime:prior.updateTime}:{create:true})}]);return json({next:input.next});}
 const match=path.match(/^\/boards\/([\w-]+)\/institutional\/(materials|offices|retrospective)(?:\/([\w-]{1,100})(?:\/(loan|return))?)?$/);if(!match)return null;
 interactive(actor);const board=await boardAccess(db,actor,match[1]),kind=match[2],collection=`boards/${board.id}/${kind}`,key=kind==="retrospective"?"event":match[3],p=`${collection}/${key}`;
 if(request.method==="GET"){
  if(kind==="retrospective"||key)return json(await db.get(p));
  return json(await db.page(collection,100,new URL(request.url).searchParams.get("pageToken")??""));
 }
 if(board.archived)throw new HttpError(403,"Gestão arquivada: somente leitura.");
 if(kind==="retrospective"){
  mesa(actor);if(!["marine-2027-copa-unesp","marine-2027-inter"].includes(board.id))throw new HttpError(400,"Use o quadro de um evento.");
  if(request.method!=="PUT")throw new HttpError(405,"Método não permitido.");
  const input=z.object({data:retrospectiveInput,expectedUpdatedAt:z.string().optional(),closeEvent:z.boolean(),reviewed:z.boolean()}).strict().parse(await request.json()),prior=await db.versioned<Retrospective>(p);
  if(prior&&prior.data.updatedAt!==input.expectedUpdatedAt)throw new HttpError(409,"A retrospectiva mudou. Reabra antes de salvar.");
  if(board.readOnly&&!board.eventClosed)throw new HttpError(403,"Quadro somente leitura.");
  if(input.data.attachmentItemId){const item=await db.get<Item>(`boards/${board.id}/items/${input.data.attachmentItemId}`);if(!item||item.deleted||item.managedRecord)throw new HttpError(400,"Escolha um item deste evento para vincular os arquivos privados.");}
  if(input.closeEvent&&!input.reviewed)throw new HttpError(400,"Revise a retrospectiva antes de encerrar o evento.");
  const record:Retrospective={...input.data,id:"event",boardId:board.id,updatedAt:now(),...(prior?.data.closedAt?{closedAt:prior.data.closedAt,closedBy:prior.data.closedBy}:input.closeEvent?{closedAt:now(),closedBy:actor.uid}:{})};
  const description=`Fornecedores: ${record.suppliers}\nPreços pagos: ${record.pricesPaid}\nContatos: ${record.contacts}\nFuncionou: ${record.worked}\nDeu errado: ${record.didNotWork}\nArquivos no item: ${record.attachmentItemId||"a definir"}`;
  const writes=await recordIndex(db,actor,board,"retrospectiva","event",`Retrospectiva — ${board.name}`,description);
  if(input.closeEvent&&!board.eventClosed){const version=await db.versioned<Board>(`boards/${board.id}`);if(!version||version.data.archived||version.data.readOnly)throw new HttpError(409,"O evento mudou. Atualize o quadro.");writes.push({path:`boards/${board.id}`,data:{...version.data,eventClosed:true,readOnly:true,formEnabled:false,updatedAt:now()}as any,updateTime:version.updateTime});}
  await db.commit([{path:p,data:record,...(prior?{updateTime:prior.updateTime}:{create:true})},...writes]);return json(record);
 }
 boardWrite(actor,board);if(!key)throw new HttpError(400,"Informe o identificador do registro.");
 if(kind==="materials"){
  const prior=await db.versioned<Material>(p);let record:Material;
  if(match[4]){if(request.method!=="POST"||!prior)throw new HttpError(404,"Material não encontrado.");const input=z.object({data:loanInput,expectedUpdatedAt:z.string()}).strict().parse(await request.json());if(prior.data.updatedAt!==input.expectedUpdatedAt)throw new HttpError(409,"O material mudou. Reabra a ficha.");
   if((match[4]==="loan"&&prior.data.loan)||(match[4]==="return"&&!prior.data.loan))throw new HttpError(409,"Confira se o material já está emprestado ou devolvido.");
   if(match[4]==="return"&&input.data.date<prior.data.loan!.date)throw new HttpError(400,"A devolução não pode anteceder o empréstimo.");
   if(prior.data.history.length>=200)throw new HttpError(400,"Histórico cheio (200 movimentos). Exporte a ficha e abra outro cadastro para continuar, preservando o original.");
   record={...prior.data,location:input.data.location,loan:match[4]==="loan"?input.data:undefined,history:[...prior.data.history,{...input.data,action:match[4]==="loan"?"empréstimo":"devolução",by:actor.uid,at:now()}],updatedAt:now()};
  }else{if(request.method!=="PUT")throw new HttpError(405,"Método não permitido.");const input=z.object({data:materialInput,expectedUpdatedAt:z.string().optional()}).strict().parse(await request.json());if(prior&&prior.data.updatedAt!==input.expectedUpdatedAt)throw new HttpError(409,"O material mudou. Reabra a ficha.");if(prior?.data.loan&&input.data.location!==prior.data.location)throw new HttpError(400,"Registre a devolução para mudar a localização de material emprestado.");record={...input.data,id:key,boardId:board.id,updatedAt:now(),history:prior?.data.history??[],...(prior?.data.loan?{loan:prior.data.loan}:{})};}
  if(new TextEncoder().encode(JSON.stringify(record)).length>750000)throw new HttpError(400,"Histórico atingiu o limite de tamanho. Exporte a ficha e preserve o cadastro antes de continuar em outra ficha.");
  const index=await recordIndex(db,actor,board,"material",key,record.name,`${record.unit} · ${record.location}\n${record.condition}\n${record.notes}\n${record.loan?"Emprestado a "+record.loan.responsible:"Disponível"}`);await db.commit([{path:p,data:record,...(prior?{updateTime:prior.updateTime}:{create:true})},...index]);return json(record);
 }
 mesa(actor);if(request.method!=="PUT")throw new HttpError(405,"Método não permitido.");const input=z.object({data:officeInput,expectedUpdatedAt:z.string().optional()}).strict().parse(await request.json()),prior=await db.versioned<Office>(p);
 if(prior&&prior.data.updatedAt!==input.expectedUpdatedAt)throw new HttpError(409,"O ofício mudou. Reabra antes de salvar.");
 try{officeTransition(prior?.data,input.data);}catch(error){throw new HttpError(400,(error as Error).message);}
 if(input.data.reminderUserId){const member=await db.get<Member>(`members/${input.data.reminderUserId}`);if(!member?.active||!canAccess(board,member.id,member.role,member.teamIds))throw new HttpError(400,"A conta do lembrete precisa ter acesso ao quadro.");}
 const year=Number(input.data.issuedOn.slice(0,4)),counterPath=`officeCounters/${year}`,version=prior?null:await db.versioned<{next:number;legacyReviewed?:boolean}>(counterPath);if(!prior&&(!version||!version.data.legacyReviewed||version.data.next>999999))throw new HttpError(400,"A mesa precisa conferir os ofícios anteriores e configurar o próximo número deste ano, inclusive após restauração de backup.");
 const record:Office={...input.data,id:key,boardId:board.id,number:prior?.data.number??version!.data.next,year,createdBy:prior?.data.createdBy??actor.uid,updatedAt:now()},closed=["respondido","cancelado"].includes(record.status);
 const index=await recordIndex(db,actor,board,"oficio",key,`Ofício ${record.number}/${year} — ${record.subject}`,`${record.recipient}\n${record.status}\n${record.body}`,{due:closed||record.status==="rascunho"?"":record.responseDue,status:closed?"Feito":"Em andamento",reminderUserId:record.reminderUserId});
 await db.commit([{path:p,data:record,...(prior?{updateTime:prior.updateTime}:{create:true})},...(!prior?[{path:counterPath,data:{id:String(year),next:record.number+1,legacyReviewed:true,updatedAt:now(),updatedBy:actor.uid},updateTime:version!.updateTime}]:[]),...index]);return json(record);
}
