import { z } from "zod";
const text=z.string().trim().max(500), name=z.string().trim().min(1).max(240);
const date=z.union([z.literal(""),z.iso.datetime()]);
export const eventSchemas={
  delegation:z.object({name,contact:text,contactPhone:text,notes:z.string().max(5000)}).strict(),
  lodging:z.object({name,address:text,capacity:z.number().int().min(0).max(100000).nullable(),delegation:text,notes:z.string().max(5000)}).strict(),
  bus:z.object({company:name,plate:text,driverName:text,driverDocument:text,driverLicense:text,contact:text,authorizationNotes:z.string().max(5000)}).strict(),
  participant:z.object({name,delegation:name,sourceItemId:z.string().regex(/^[\w-]{0,180}$/)}).strict(),
  shift:z.object({name,location:text,start:date,end:date}).strict().refine(v=>!v.start||!v.end||v.start<=v.end,"O fim deve ser posterior ao início."),
  checklist:z.object({modality:name,task:name,done:z.boolean()}).strict(),
};
export type EventKind=keyof typeof eventSchemas;
export const eventLabels:Record<EventKind,string>={delegation:"Delegações",lodging:"Alojamentos",bus:"Ônibus e motoristas",participant:"Credenciamento",shift:"Escalas de voluntários",checklist:"Checklist por modalidade"};
export type OperationRecord={id:string;boardId:string;kind:string;data:Record<string,unknown>;createdAt:string;updatedAt:string;createdBy:string;updatedBy:string;deleted?:boolean};
export function badgePayload(boardId:string,code:string){return `farol:badge:${boardId}:${code}`;}
export function readBadge(value:string){const match=value.match(/^farol:badge:([\w-]{1,180}):([a-f0-9-]{36})$/);return match?{boardId:match[1],code:match[2]}:null;}
