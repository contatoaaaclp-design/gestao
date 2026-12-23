import {newItem,type Item,type Board}from"../shared/model";
import {itemSnapshot}from"../shared/weekly";
import {DB,HttpError,id,now}from"./db";
import type{Actor}from"./auth";
export async function recordIndex(db:DB,actor:Actor,board:Board,kind:string,recordId:string,name:string,description:string,reminder?:Pick<Item,"due"|"status"|"reminderUserId">){
 const labels:Record<string,string>={delegation:"delegação",lodging:"alojamento",bus:"ônibus",participant:"credenciamento",shift:"escala",checklist:"checklist",produto:"produto",pedido:"pedido",material:"material",oficio:"ofício",retrospectiva:"retrospectiva"};
 const itemId=`record-${kind}-${recordId}`,path=`boards/${board.id}/items/${itemId}`,prior=await db.versioned<Item>(path);
 if(!/^[\w-]{1,180}$/.test(itemId))throw new HttpError(400,"Identificador do registro muito longo ou inválido.");
 if(prior&&(!prior.data.managedRecord||prior.data.managedRecord.id!==recordId||prior.data.managedRecord.kind!==kind))throw new HttpError(409,"O identificador já pertence a outro item. Crie o registro com outro identificador.");
 const item:Item={...newItem(board.id,name.slice(0,240),board.groups[0]),...prior?.data,id:itemId,boardId:board.id,name:name.slice(0,240),description:description.slice(0,20000),department:board.department??actor.member.department??"",managedRecord:{kind,id:recordId},kind,updatedAt:now()};
 if(reminder)Object.assign(item,reminder);
 const activityId=id();return[{path,data:item,...(prior?{updateTime:prior.updateTime}:{create:true})},{path:`boards/${board.id}/activities/${activityId}`,data:{id:activityId,boardId:board.id,itemId,changeKind:prior?"updated":"created",...(prior?{before:itemSnapshot(prior.data)}:{}),after:itemSnapshot(item),text:`Registro de ${labels[kind]??kind} ${prior?"atualizado":"criado"}`,author:actor.member.name,createdAt:now()},create:true}];
}
