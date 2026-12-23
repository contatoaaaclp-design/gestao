import { DB, HttpError, now, id } from "./db";
import { admin, boardAccess, boardWrite, type Actor } from "./auth";
import { financeInput, snapshotInput } from "../shared/finance";
import{z}from"zod";
export async function financeRoute(
  request: Request,
  db: DB,
  actor: Actor,
  path: string,
) {
  const reconcile=path.match(/^\/boards\/([\w-]+)\/finance\/([\w-]+)\/reconcile$/);
  if(reconcile){admin(actor);const board=await boardAccess(db,actor,reconcile[1]);if(board.accessPolicy!=="mesa"||!board.id.endsWith("-financeiro"))throw new HttpError(403,"Use o Financeiro da mesa.");boardWrite(actor,board);if(board.archived)throw new HttpError(403,"Quadro arquivado: somente leitura.");if(request.method!=="POST")throw new HttpError(405,"Método não permitido.");const input=z.object({payment:z.enum(["Pix","Transferência","Dinheiro","Cartão"]),receivedAt:z.union([z.literal(""),z.iso.datetime()]),category:z.string().trim().min(1).max(120),event:z.string().max(120)}).strict().parse(await request.json());if(input.receivedAt&&input.receivedAt>now())throw new HttpError(400,"O recebimento não pode ter horário futuro.");const entryPath=`boards/${board.id}/finance/${reconcile[2]}`,prior=await db.versioned<any>(entryPath);if(!prior||prior.data.deleted)throw new HttpError(404,"Lançamento não encontrado.");const activityId=id();await db.commit([{path:entryPath,data:{...prior.data,...input,receivedAt:input.receivedAt||undefined,reconciledBy:actor.uid,reconciledAt:now()},updateTime:prior.updateTime},{path:`boards/${board.id}/activities/${activityId}`,data:{id:activityId,boardId:board.id,itemId:"",text:`Lançamento ${reconcile[2]} conciliado por pessoa: ${input.payment} / ${input.category}`,author:actor.member.name,createdAt:now()},create:true}]);return Response.json({ok:true});}
  const linkMatch=path.match(/^\/boards\/([\w-]+)\/finance\/([\w-]+)\/link$/);
  if(linkMatch){admin(actor);const board=await boardAccess(db,actor,linkMatch[1]);if(board.accessPolicy!=="mesa"||!board.id.endsWith("-financeiro"))throw new HttpError(403,"Use o Financeiro da mesa.");boardWrite(actor,board);if(request.method!=="POST")throw new HttpError(405,"Método não permitido.");const input=z.object({linkedBoardId:z.string().regex(/^[\w-]{0,180}$/),linkedItemId:z.string().regex(/^[\w-]{0,180}$/)}).strict().parse(await request.json());if(!!input.linkedBoardId!==!!input.linkedItemId)throw new HttpError(400,"Informe quadro e item juntos.");if(input.linkedBoardId){await boardAccess(db,actor,input.linkedBoardId);const item=await db.get<any>(`boards/${input.linkedBoardId}/items/${input.linkedItemId}`);if(!item||item.deleted)throw new HttpError(404,"Item do evento não encontrado.");}const entryPath=`boards/${board.id}/finance/${linkMatch[2]}`,prior=await db.versioned<any>(entryPath);if(!prior||prior.data.deleted)throw new HttpError(404,"Lançamento não encontrado.");const activityId=id();await db.commit([{path:entryPath,data:{...prior.data,...input,linkedBy:actor.uid,linkedAt:now()},updateTime:prior.updateTime},{path:`boards/${board.id}/activities/${activityId}`,data:{id:activityId,boardId:board.id,itemId:"",text:`Vínculo do lançamento ${linkMatch[2]} atualizado`,author:actor.member.name,createdAt:now()},create:true}]);return Response.json({ok:true});}
  const snapshotMatch = path.match(/^\/boards\/([\w-]+)\/finance-snapshot$/);
  if (snapshotMatch) {
    admin(actor);
    const board = await boardAccess(db,actor,snapshotMatch[1]);
    if (board.accessPolicy !== "mesa" || !board.id.endsWith("-financeiro")) throw new HttpError(403,"Use o Financeiro da mesa.");
    const snapshotPath = `boards/${board.id}/financeSnapshots/latest`;
    if (request.method === "GET") return Response.json(await db.get(snapshotPath),{headers:{"Cache-Control":"no-store"}});
    if (request.method === "PUT") {
      boardWrite(actor,board);
      const input = snapshotInput.parse(await request.json());
      if (input.asOf > now()) throw new HttpError(400,"O extrato não pode ter data futura.");
      const prior = await db.versioned(snapshotPath);
      const recordId = id();
      const record = {...input,id:"latest",createdBy:actor.uid,createdAt:now()};
      await db.commit([{path:snapshotPath,data:record,...(prior?{updateTime:prior.updateTime}:{create:true})},{path:`boards/${board.id}/financeSnapshots/${recordId}`,data:{...record,id:recordId},create:true}]);
      return Response.json(record,{headers:{"Cache-Control":"no-store"}});
    }
    throw new HttpError(405,"Método não permitido.");
  }
  const match = path.match(/^\/boards\/([\w-]+)\/finance(?:\/([\w-]+))?$/);
  if (!match) return null;
  admin(actor);
  const board = await boardAccess(db, actor, match[1]);
  if (board.accessPolicy !== "mesa" || !board.id.endsWith("-financeiro"))
    throw new HttpError(403, "Use o quadro Financeiro da mesa.");
  const collection = `boards/${board.id}/finance`;
  if (request.method === "GET" && !match[2]) {
    const after = new URL(request.url).searchParams.get("after") ?? "";
    if (after && !/^[\w-]{1,180}$/.test(after))
      throw new HttpError(400, "Cursor inválido.");
    const items = await db.scan<any>(collection, 100, after);
    return Response.json(
      { items: items.filter(entry => !entry.deleted), next: items.length === 100 ? items.at(-1)!.id : "" },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  if (request.method === "PUT" && match[2]) {
    boardWrite(actor, board);
    const input = financeInput.parse(await request.json());
    if(input.receivedAt&&input.receivedAt>now())throw new HttpError(400,"O recebimento não pode ter horário futuro.");
    if(!!input.linkedBoardId!==!!input.linkedItemId)throw new HttpError(400,"Informe quadro e item juntos.");
    if(input.linkedBoardId){await boardAccess(db,actor,input.linkedBoardId);if(!await db.get(`boards/${input.linkedBoardId}/items/${input.linkedItemId}`))throw new HttpError(400,"Item vinculado não encontrado.");}
    const entry = {
      ...input,
      id: match[2],
      boardId: board.id,
      createdBy: actor.uid,
      createdAt: now(),
    };
    await db.commit([
      { path: `${collection}/${match[2]}`, data: entry, create: true },
    ]);
    return Response.json(entry, { status: 201 });
  }
  throw new HttpError(405, "Método não permitido.");
}
