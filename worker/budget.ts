import{z}from"zod";
import{budgetInput,type BankRow,type Budget}from"../shared/budget";
import{admin,boardAccess,boardWrite,type Actor}from"./auth";
import{DB,HttpError,digest,id,now}from"./db";
const json=(v:unknown)=>Response.json(v,{headers:{"Cache-Control":"no-store"}});
const bankRow=z.object({bankId:z.string().max(240),date:z.iso.date(),description:z.string().trim().min(1).max(500),direction:z.enum(["entrada","saida"]),amountCents:z.number().int().positive().max(100000000000),occurrence:z.number().int().min(0).max(199)}).strict();
export async function budgetRoute(request:Request,db:DB,actor:Actor,path:string){
 const match=path.match(/^\/boards\/([\w-]+)\/(budgets|bank-import)(?:\/([\w-]+))?$/);if(!match)return null;
 admin(actor);const board=await boardAccess(db,actor,match[1]);if(board.accessPolicy!=="mesa"||!board.id.endsWith("-financeiro"))throw new HttpError(403,"Orçamento e extrato exclusivos do Financeiro da mesa.");
 if(match[2]==="budgets"){
  const collection=`boards/${board.id}/budgets`;
  if(request.method==="GET")return json(await db.page<Budget>(collection,100,new URL(request.url).searchParams.get("pageToken")??""));
  if(request.method==="PUT"&&match[3]){boardWrite(actor,board);const input=z.object({budget:budgetInput,expectedUpdatedAt:z.string().optional()}).strict().parse(await request.json());
   if(input.budget.linkedBoardId){await boardAccess(db,actor,input.budget.linkedBoardId);if(!await db.get(`boards/${input.budget.linkedBoardId}/items/${input.budget.linkedItemId}`))throw new HttpError(400,"Item vinculado não encontrado.");}
   const path=`${collection}/${match[3]}`,prior=await db.versioned<Budget>(path);if(prior&&prior.data.updatedAt!==input.expectedUpdatedAt)throw new HttpError(409,"O orçamento mudou. Reabra antes de salvar.");const record={...input.budget,id:match[3],updatedAt:now(),updatedBy:actor.uid};await db.commit([{path,data:record,...(prior?{updateTime:prior.updateTime}:{create:true})}]);return json(record);
  }
 }
 if(match[2]==="bank-import"&&request.method==="POST"){
  boardWrite(actor,board);const input=z.object({account:z.string().trim().min(1).max(120),category:z.string().trim().min(1).max(120),event:z.string().trim().max(120),department:z.string().max(50),rows:z.array(bankRow).min(1).max(200),confirmed:z.boolean().default(false),expectedNew:z.number().int().min(0).max(200).optional()}).strict().parse(await request.json());
  if(board.archived)throw new HttpError(403,"Financeiro arquivado: somente leitura.");
  const accountPath=`boards/${board.id}/bankImportSettings/config`,account=await db.versioned<{account:string}>(accountPath);
  if(account&&account.data.account!==input.account)throw new HttpError(409,"Use o mesmo identificador da conta Cora configurado no primeiro lote, para evitar duplicação.");
  const prepared=await Promise.all(input.rows.map(async(row:BankRow)=>({row,id:"cora-"+await digest(JSON.stringify([input.account,row.bankId||[row.date,row.description,row.direction,row.amountCents,row.occurrence]]))})));
  if(new Set(prepared.map(r=>r.id)).size!==prepared.length)throw new HttpError(400,"O arquivo contém IDs de transação repetidos. Revise antes de importar.");
  const paths=prepared.map(r=>`boards/${board.id}/finance/${r.id}`),existing=await db.getMany(paths),fresh=prepared.filter((_,n)=>!existing.has(paths[n]));
  if(!input.confirmed)return json({newCount:fresh.length,duplicates:prepared.length-fresh.length,rows:prepared.map((r,n)=>({...r.row,duplicate:existing.has(paths[n])}))});
  if(input.expectedNew!==fresh.length)throw new HttpError(409,"A prévia mudou. Refaça a conferência do extrato.");
  if(fresh.length){const auditId=id();await db.commit([...(!account?[{path:accountPath,data:{id:"config",account:input.account,createdBy:actor.uid,createdAt:now()},create:true}]:[]),...fresh.map(({row,id:entryId})=>({path:`boards/${board.id}/finance/${entryId}`,data:{id:entryId,boardId:board.id,date:row.date,description:row.description,direction:row.direction,amountCents:row.amountCents,category:input.category,event:input.event,department:input.department,payment:"a confirmar",receipt:"",source:"Cora CSV",bankId:row.bankId,importAccount:input.account,createdBy:actor.uid,createdAt:now()},create:true})),{path:`boards/${board.id}/activities/${auditId}`,data:{id:auditId,boardId:board.id,itemId:"",text:`Extrato Cora importado após prévia: ${fresh.length} lançamentos, ${prepared.length-fresh.length} duplicados ignorados`,author:actor.member.name,createdAt:now()},create:true}]);}
  return json({imported:fresh.length,duplicates:prepared.length-fresh.length});
 }
 throw new HttpError(405,"Método não permitido.");
}
