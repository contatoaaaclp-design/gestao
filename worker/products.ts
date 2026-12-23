import {z}from"zod";
import {orderInput,variantInput,type ProductOrder,type Variant}from"../shared/products";
import {boardAccess,boardWrite,interactive,type Actor}from"./auth";
import {DB,HttpError,id,now,digest}from"./db";
import type{Item}from"../shared/model";
import{recordIndex}from"./record-index";
const json=(data:unknown)=>Response.json(data,{headers:{"Cache-Control":"no-store"}});
export async function productsRoute(request:Request,db:DB,actor:Actor,path:string){
 const match=path.match(/^\/boards\/([\w-]+)\/products\/(variants|orders|settings)(?:\/([\w-]+)(?:\/(payment|advance))?)?$/);if(!match)return null;
 interactive(actor);const board=await boardAccess(db,actor,match[1]);if(board.department!=="Produtos"||board.accessPolicy!=="department")throw new HttpError(403,"Use o quadro de Produtos.");if(request.method!=="GET"){boardWrite(actor,board);if(board.archived)throw new HttpError(403,"Quadro arquivado: somente leitura.");}
 const collection=`boards/${board.id}/${match[2]==="variants"?"productVariants":"productOrders"}`,recordPath=`${collection}/${match[3]}`;
 if(match[2]==="settings"){
  const settingsPath=`boards/${board.id}/productSettings/config`;
  if(request.method==="GET")return json(await db.get(settingsPath)??{pixKey:""});
  if(request.method==="PUT"){const input=z.object({pixKey:z.string().trim().max(240)}).strict().parse(await request.json());await db.set(settingsPath,{...input,id:"config",updatedBy:actor.uid,updatedAt:now()});return json(input);}
 }
 if(request.method==="GET"&&!match[3])return json(await db.page(collection,100,new URL(request.url).searchParams.get("pageToken")??""));
 if(request.method==="PUT"&&match[2]==="variants"&&match[3]&&!match[4]){
  const input=z.object({variant:variantInput,expectedUpdatedAt:z.string().optional(),reason:z.string().trim().max(500)}).strict().parse(await request.json()),prior=await db.versioned<Variant>(recordPath);
  if(prior&&prior.data.updatedAt!==input.expectedUpdatedAt)throw new HttpError(409,"O estoque mudou. Reabra a variante.");
  if(prior&&prior.data.stock!==input.variant.stock&&!input.reason)throw new HttpError(400,"Informe o motivo do ajuste de estoque.");
  const record={...input.variant,id:match[3],boardId:board.id,updatedAt:now(),updatedBy:actor.uid},activityId=id(),index=await recordIndex(db,actor,board,"produto",record.id,`${record.name} / ${record.size}`,"Estoque, preços e margem no painel de Produtos.");await db.commit([{path:recordPath,data:record,...(prior?{updateTime:prior.updateTime}:{create:true})},{path:`boards/${board.id}/activities/${activityId}`,data:{id:activityId,boardId:board.id,itemId:"",text:`Estoque ${record.name} / ${record.size}: ${prior?.data.stock??"a definir"} → ${record.stock}. ${input.reason}`,author:actor.member.name,createdAt:now()},create:true},...index]);return json(record);
 }
 if(request.method==="POST"&&match[2]==="orders"&&!match[3]){
  const input=orderInput.parse(await request.json()),variant=await db.get<Variant>(`boards/${board.id}/productVariants/${input.variantId}`);if(!variant||variant.priceCents==null)throw new HttpError(400,"Preço a definir. Configure a variante antes de confirmar o pedido.");
  if(input.sourceItemId){const source=await db.get<Item>(`boards/${board.id}/items/${input.sourceItemId}`);if(!source||source.deleted||!source.formResponse)throw new HttpError(400,"Resposta de formulário não encontrada neste quadro.");}
  const orderId=input.sourceItemId?"form-"+await digest(input.sourceItemId):input.operationId??id(),orderPath=`${collection}/${orderId}`,prior=await db.get<ProductOrder>(orderPath);if(prior){if(prior.variantId!==input.variantId||prior.quantity!==input.quantity||prior.customer!==input.customer||prior.sourceItemId!==input.sourceItemId)throw new HttpError(409,"Esta inscrição ou revisão já tem pedido. Reabra o pedido existente.");return json(prior);}
  const order:ProductOrder={...input,id:orderId,boardId:board.id,status:"aguardando Pix",unitPriceCents:variant.priceCents,unitCostCents:variant.costCents,createdAt:now(),updatedAt:now()},index=await recordIndex(db,actor,board,"pedido",orderId,`Pedido — ${order.customer}`,`${variant.name} / ${variant.size} · ${order.quantity} unidades · ${order.status}`);await db.commit([{path:orderPath,data:order,create:true},...index]);return json(order);
 }
 if(request.method==="POST"&&match[2]==="orders"&&match[3]&&match[4]){
  const order=await db.versioned<ProductOrder>(recordPath);if(!order)throw new HttpError(404,"Pedido não encontrado.");
  const activityId=id();let next:ProductOrder={...order.data,updatedAt:now()};const writes:{path:string;data:object;create?:boolean;updateTime?:string}[]=[];
  if(match[4]==="payment"){
   z.object({confirmed:z.literal(true)}).strict().parse(await request.json());if(order.data.status!=="aguardando Pix")return json(order.data);
   const variantPath=`boards/${board.id}/productVariants/${order.data.variantId}`,variant=await db.versioned<Variant>(variantPath);if(!variant||variant.data.stock<order.data.quantity)throw new HttpError(409,"Estoque insuficiente. Nenhuma baixa ou pagamento foi registrado.");
   next={...next,status:"pago",confirmedBy:actor.uid,confirmedAt:now(),unitCostCents:variant.data.costCents};writes.push({path:variantPath,data:{...variant.data,stock:variant.data.stock-order.data.quantity,updatedAt:now(),updatedBy:actor.uid},updateTime:variant.updateTime});
  }else{const input=z.object({next:z.enum(["separado","retirado"])}).strict().parse(await request.json());const status=order.data.status;if(input.next===status)return json(order.data);if(status!=="pago"&&status!=="separado")throw new HttpError(400,"Confirme o pagamento antes de separar ou retirar.");next.status=status==="pago"?"separado":"retirado";if(input.next!==next.status)throw new HttpError(400,"Siga a ordem: pago, separado, retirado.");}
  const index=await recordIndex(db,actor,board,"pedido",order.data.id,`Pedido — ${order.data.customer}`,`${order.data.quantity} unidades · ${next.status}`);
  writes.push({path:recordPath,data:next,updateTime:order.updateTime},{path:`boards/${board.id}/activities/${activityId}`,data:{id:activityId,boardId:board.id,itemId:order.data.sourceItemId,text:`Pedido ${order.data.id}: ${order.data.status} → ${next.status}; confirmado por pessoa autenticada`,author:actor.member.name,createdAt:now()},create:true},...index);await db.commit(writes);return json(next);
 }
 throw new HttpError(405,"Método não permitido.");
}
