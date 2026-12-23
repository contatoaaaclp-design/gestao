import { canAccess, type Board, type Item, type Member } from "../shared/model";
import{reais,type FinanceEntry}from"../shared/finance";
export const offlineKey = "farol-offline-v1";
export function offlineStorage(): Storage | undefined { try { return window.localStorage; } catch { return undefined; } }
export type OfflineSnapshot = { userId: string; boards: { board: Pick<Board,"id"|"name"> & {columns?:Board["columns"];view?:"finance"}; items: Partial<Item>[]; savedAt: string }[] };
export function clearOffline(storage: Pick<Storage,"removeItem"> | undefined) { try { storage?.removeItem(offlineKey); } catch { /* browser storage unavailable */ } }
export function readOffline(storage: Pick<Storage,"getItem">, userId: string): OfflineSnapshot {
  try { const data = JSON.parse(storage.getItem(offlineKey) ?? "null"); if(data?.userId === userId && Array.isArray(data.boards)) return data; } catch { /* malformed cache */ }
  return {userId,boards:[]};
}
export function pruneOffline(storage:Storage, member:Member, boards:Board[]) {
  const data = readOffline(storage,member.id);
  data.boards = data.boards.filter(entry => boards.some(b => b.id === entry.board.id && member.active && canAccess(b,member.id,member.role,member.teamIds)));
  try { storage.setItem(offlineKey,JSON.stringify(data)); } catch { clearOffline(storage); }
}
export function saveOffline(storage:Storage, member:Member, board:Board, items:Item[]) {
  if(board.accessPolicy==="mesa"&&board.id.endsWith("-financeiro"))return;
  if (!member.active || !canAccess(board,member.id,member.role,member.teamIds)) return;
  const data = readOffline(storage,member.id);
  const columns=board.columns.filter(c=>["text","number","currency","date","checkbox","select","tags","location"].includes(c.type)).map(c=>({id:c.id,name:c.name,type:c.type}));
  const rows = items.filter(i=>i.boardId===board.id&&!i.deleted&&!i.archived).map(i=>({id:i.id,name:i.name,status:i.status,priority:i.priority,start:i.start,due:i.due,department:i.department,responsiblePerson:i.responsiblePerson,description:i.description,values:Object.fromEntries(Object.entries(i.values).filter(([key])=>columns.some(c=>c.id===key)))}));
  // No board configuration, keys, attachment metadata, form answers or credentials.
  data.boards = [{board:{id:board.id,name:board.name,columns},items:rows,savedAt:new Date().toISOString()},...data.boards.filter(e=>e.board.id!==board.id)].slice(0,5);
  try { storage.setItem(offlineKey,JSON.stringify(data)); } catch { /* Keep prior complete snapshot if storage is full. */ }
}
export function saveFinanceOffline(storage:Storage,member:Member,board:Board,entries:FinanceEntry[]){
 if(!member.active||member.role!=="admin"||!canAccess(board,member.id,member.role,member.teamIds))return;
 const data=readOffline(storage,member.id),items=entries.map(e=>({id:e.id,name:`${e.date} · ${e.description}`,description:`${e.direction==="entrada"?"Entrada":"Saída"}: ${reais(e.amountCents)} · ${e.category} · ${e.event||"evento a definir"} · ${e.payment}`}));
 data.boards=[{board:{id:board.id,name:board.name,view:"finance" as const},items,savedAt:new Date().toISOString()},...data.boards.filter(e=>e.board.id!==board.id)].slice(0,5);
 try{storage.setItem(offlineKey,JSON.stringify(data));}catch{/* Preserve previous complete copy. */}
}
