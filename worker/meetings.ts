import { emailEvent } from "./email";
import { z } from "zod";
import { meetingActionInput } from "../shared/meetings";
import { canAccess, newItem, type Board, type Item, type Member } from "../shared/model";
import { itemSnapshot } from "../shared/weekly";
import { admin, boardAccess, boardWrite, type Actor } from "./auth";
import { DB, HttpError, digest, now } from "./db";
export async function meetingsRoute(request:Request,db:DB,actor:Actor,path:string) {
  const match=path.match(/^\/boards\/([\w-]+)\/items\/([\w-]+)\/meeting-actions$/);if(!match)return null;
  admin(actor);if(request.method!=="POST")throw new HttpError(405,"Método não permitido.");
  const source=await boardAccess(db,actor,match[1]);boardWrite(actor,source);
  if(source.id!=="marine-2027-atas")throw new HttpError(400,"Use o quadro ATAS E REUNIÕES 2027.");
  const input=z.object({operationId:z.uuid(),expectedUpdatedAt:z.string(),sourceText:z.string().max(100000),agendaReviewed:z.literal(true),actions:z.array(meetingActionInput).min(1).max(30)}).strict().parse(await request.json());
  if(new Set(input.actions.map(a=>a.targetBoardId)).size>5)throw new HttpError(400,"Use até cinco quadros de destino por revisão.");
  const sourceVersion=await db.versioned<Board>(`boards/${source.id}`);
  if(!sourceVersion)throw new HttpError(404,"Quadro de atas indisponível.");
  boardWrite(actor,sourceVersion.data);
  const meeting=await db.versioned<Item>(`boards/${source.id}/items/${match[2]}`);
  if(!meeting||meeting.data.deleted||meeting.data.archived||meeting.data.parentId)throw new HttpError(404,"Ata não encontrada.");
  const operationPath=`boards/${source.id}/meetingReviews/${input.operationId}`,hash=await digest(JSON.stringify(input));
  const prior=await db.get<any>(operationPath);
  if(prior){if(prior.hash!==hash)throw new HttpError(409,"Esta confirmação já foi usada para outra revisão.");return Response.json({items:prior.items,alreadyCreated:true},{headers:{"Cache-Control":"no-store"}});}
  if(meeting.data.updatedAt!==input.expectedUpdatedAt)throw new HttpError(409,"A ata mudou. Revise os encaminhamentos novamente.");
  type Write={path:string;data:object;create?:boolean;updateTime?:string};
  const writes:Write[]=[{path:`boards/${source.id}/items/${match[2]}`,data:meeting.data,updateTime:meeting.updateTime}];
  if(sourceVersion)writes.push({path:`boards/${source.id}`,data:sourceVersion.data,updateTime:sourceVersion.updateTime});
  const destinations=new Map<string,Board>(),created:{boardId:string;itemId:string}[]=[];
  const owners=new Map<string,Member|null>();
  for(const [index,action]of input.actions.entries()) {
    let target=destinations.get(action.targetBoardId);
    if(!target){target=await boardAccess(db,actor,action.targetBoardId);boardWrite(actor,target);destinations.set(target.id,target);}
    if(target.archived||target.accessPolicy!=="department"||target.department!==action.department)throw new HttpError(400,"Encaminhe somente ao quadro da diretoria responsável.");
    if(action.owner){if(!owners.has(action.owner))owners.set(action.owner,await db.get<Member>(`members/${action.owner}`));const owner=owners.get(action.owner);if(!owner?.active||owner.department!==action.department||!canAccess(target,owner.id,owner.role,owner.teamIds))throw new HttpError(400,"Responsável fora da diretoria ou sem acesso.");}
    const itemId=`ata-${input.operationId}-${index}`,date=now();
    const item:Item={...newItem(target.id,action.name,target.groups[0]),id:itemId,department:action.department,responsiblePerson:action.responsiblePerson,owner:action.owner,due:action.due,sourceMeetingId:meeting.data.id,sourceBoardId:source.id,sourceActionId:input.operationId,description:"Encaminhamento revisado e confirmado pela mesa após conferência da Agenda."};
    const activityId=`ata-${input.operationId}-${index}`;
    writes.push({path:`boards/${target.id}/items/${itemId}`,data:item,create:true},{path:`boards/${target.id}/activities/${activityId}`,data:{id:activityId,boardId:target.id,itemId,changeKind:"created",after:itemSnapshot(item),text:"Item criado a partir de ata, após revisão e conferência da Agenda",author:actor.member.name,createdAt:date},create:true});
    created.push({boardId:target.id,itemId});
    writes.push({path:`automationEvents/${itemId}`,data:{id:itemId,boardId:target.id,item,previous:null,email:emailEvent(`meeting-${itemId}`,"meeting",target,item),attempts:0,createdAt:date},create:true});
  }
  for(const target of destinations.values()) {
    const version=await db.versioned<Board>(`boards/${target.id}`);if(!version||version.data.updatedAt!==target.updatedAt)throw new HttpError(409,"O quadro de destino mudou. Revise novamente.");
    boardWrite(actor,version.data);
    if(version.data.archived||version.data.accessPolicy!=="department"||version.data.department!==target.department)throw new HttpError(409,"As permissões do destino mudaram. Revise novamente.");
    const graph=await db.versioned<{revision:number}>(`boardRevisions/${target.id}`);
    writes.push({path:`boards/${target.id}`,data:version.data,updateTime:version.updateTime},{path:`boardRevisions/${target.id}`,data:{revision:(graph?.data.revision??0)+1},...(graph?{updateTime:graph.updateTime}:{create:true})});
  }
  const auditId=`ata-${input.operationId}`;
  writes.push({path:operationPath,data:{id:input.operationId,hash,items:created,sourceText:input.sourceText,createdBy:actor.uid,createdAt:now(),agendaReviewed:true,meetingId:meeting.data.id},create:true},{path:`boards/${source.id}/activities/${auditId}`,data:{id:auditId,boardId:source.id,itemId:meeting.data.id,text:`${created.length} encaminhamentos confirmados após revisão e conferência da Agenda`,author:actor.member.name,createdAt:now()},create:true});
  await db.commit(writes);return Response.json({items:created,alreadyCreated:false},{status:201,headers:{"Cache-Control":"no-store"}});
}
