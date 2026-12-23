import { z } from "zod";
import { eventSchemas, eventLabels, readBadge, badgePayload, type EventKind, type OperationRecord } from "../shared/event-operations";
import { boardAccess, interactive, type Actor } from "./auth";
import { DB,HttpError,id,now,digest } from "./db";
import type { Board, Item } from "../shared/model";
import {recordIndex}from"./record-index";
function staff(actor:Actor,board:Board){interactive(actor);if(!actor.member.active||!(actor.member.role==="admin"||["Eventos","Esportes"].includes(actor.member.department??"")))throw new HttpError(403,"Modo evento disponível à mesa, Eventos e Esportes com acesso ao quadro.");if(!["marine-2027-copa-unesp","marine-2027-inter"].includes(board.id))throw new HttpError(400,"Use um quadro de evento da gestão.");}
const json=(value:unknown)=>Response.json(value,{headers:{"Cache-Control":"no-store"}});
export async function eventOperationsRoute(request:Request,db:DB,actor:Actor,path:string){
  const match=path.match(/^\/boards\/([\w-]+)\/event-records(?:\/([\w-]+)(?:\/(badge|check))?)?$/);
  if(!match)return null;const board=await boardAccess(db,actor,match[1]);staff(actor,board);
  const collection=`boards/${board.id}/eventRecords`,recordPath=match[2]?`${collection}/${match[2]}`:"";
  if(request.method==="GET"&&!match[2])return json(await db.page<OperationRecord>(collection,100,new URL(request.url).searchParams.get("pageToken")??""));
  if(request.method==="POST"&&match[2]==="validate"&&!match[3]){
    const input=z.object({payload:z.string().max(500),checkIn:z.boolean().default(false)}).strict().parse(await request.json());const code=readBadge(input.payload);
    if(!code||code.boardId!==board.id)throw new HttpError(400,"QR de outro evento ou código inválido.");
    const badge=await db.get<{recordId:string;revoked:boolean}>(`boards/${board.id}/eventBadges/${await digest(code.code)}`);
    if(!badge||badge.revoked)throw new HttpError(404,"Credencial inválida ou revogada.");
    const record=await db.versioned<OperationRecord>(`${collection}/${badge.recordId}`);
    if(!record||record.data.deleted||record.data.kind!=="participant"||record.data.data.badgeDigest!==await digest(code.code))throw new HttpError(404,"Credencial indisponível.");
    const checked=!!record.data.data.checkedInAt;
    if(input.checkIn&&!checked){if(board.readOnly||board.archived)throw new HttpError(403,"Evento encerrado: somente leitura.");const activityId=id();await db.commit([{path:`${collection}/${badge.recordId}`,data:{...record.data,data:{...record.data.data,checkedInAt:now(),checkedInBy:actor.uid},updatedAt:now(),updatedBy:actor.uid},updateTime:record.updateTime},{path:`boards/${board.id}/activities/${activityId}`,data:{id:activityId,boardId:board.id,itemId:String(record.data.data.sourceItemId??""),text:`Credenciamento confirmado: ${record.data.data.name}`,author:actor.member.name,createdAt:now()},create:true}]);}
    return json({valid:true,participant:{name:record.data.data.name,delegation:record.data.data.delegation},alreadyCheckedIn:checked,checkedIn:checked||input.checkIn});
  }
  if(request.method==="POST"&&match[3]==="badge"){
    if(board.readOnly||board.archived)throw new HttpError(403,"Evento encerrado: somente leitura.");
    const record=await db.versioned<OperationRecord>(recordPath);if(!record||record.data.kind!=="participant"||record.data.deleted)throw new HttpError(404,"Inscrição não encontrada.");
    const code=id(),key=await digest(code);await db.commit([{path:recordPath,data:{...record.data,data:{...record.data.data,badgeDigest:key},updatedAt:now(),updatedBy:actor.uid},updateTime:record.updateTime},{path:`boards/${board.id}/eventBadges/${key}`,data:{id:key,recordId:record.data.id,revoked:false,createdAt:now(),createdBy:actor.uid},create:true}]);return json({payload:badgePayload(board.id,code)});
  }
  if(request.method==="DELETE"&&match[3]==="badge"){
    const record=await db.versioned<OperationRecord>(recordPath);if(!record)throw new HttpError(404,"Inscrição não encontrada.");
    await db.commit([{path:recordPath,data:{...record.data,data:{...record.data.data,badgeDigest:""},updatedAt:now(),updatedBy:actor.uid},updateTime:record.updateTime}]);return json({ok:true});
  }
  if(request.method==="PUT"&&match[2]&&!match[3]){
    if(board.readOnly||board.archived)throw new HttpError(403,"Evento encerrado: somente leitura.");
    const input=z.object({kind:z.enum(["delegation","lodging","bus","participant","shift","checklist"]),data:z.record(z.string(),z.unknown()),expectedUpdatedAt:z.string().optional()}).strict().parse(await request.json());
    const data=eventSchemas[input.kind as EventKind].parse(input.data);
    const resolvedId=input.kind==="participant"&&"sourceItemId"in data&&data.sourceItemId?"registration-"+await digest(String(data.sourceItemId)):match[2];
    const resolvedPath=`${collection}/${resolvedId}`,prior=await db.versioned<OperationRecord>(resolvedPath);
    if(prior&&(prior.data.kind!==input.kind||input.expectedUpdatedAt!==prior.data.updatedAt))throw new HttpError(409,"O registro mudou. Reabra antes de editar.");
    if(input.kind==="participant"&&"sourceItemId"in data&&data.sourceItemId){const source=await db.get<Item>(`boards/${board.id}/items/${data.sourceItemId}`);if(!source||source.deleted||!source.formResponse)throw new HttpError(400,"Escolha uma resposta de formulário deste evento para revisão.");}
    const record:OperationRecord={id:resolvedId,boardId:board.id,kind:input.kind,data:{...prior?.data.data,...data},createdAt:prior?.data.createdAt??now(),createdBy:prior?.data.createdBy??actor.uid,updatedAt:now(),updatedBy:actor.uid};
    const label=String(input.kind==="participant"?record.data.delegation:record.data.name??record.data.company??record.data.task);
    const index=await recordIndex(db,actor,board,input.kind,resolvedId,`${eventLabels[input.kind]} — ${label}`,"Ficha operacional no Modo evento. Dados de contato e credenciamento exigem acesso da equipe autorizada.");
    await db.commit([{path:resolvedPath,data:record,...(prior?{updateTime:prior.updateTime}:{create:true})},...index]);return json(record);
  }
  throw new HttpError(405,"Método não permitido.");
}
