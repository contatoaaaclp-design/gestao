import{beforeEach,afterEach,expect,it,vi}from"vitest";
import{createRequire}from"node:module";
import QRCode from"qrcode";
import decode from"jsqr";
import{marineBoards}from"../shared/marine";
import{newItem,visibleItems,type Board}from"../shared/model";
import{badgePayload,readBadge}from"../shared/event-operations";
import{bankCsv,budgetActual}from"../shared/budget";
import{productMargin}from"../shared/products";
import{statementBalance}from"../shared/finance";
import{saveFinanceOffline,readOffline,clearOffline}from"../src/offline-cache";
import{eventOperationsRoute}from"../worker/event-operations";
import{productsRoute}from"../worker/products";
import{budgetRoute}from"../worker/budget";
import{saveItem}from"../worker/operations";
import{DB,HttpError,type Env}from"../worker/db";
import{boardBackupKinds,backupSafe}from"../shared/backup";
import{restoreBackup}from"../scripts/restore";
const mesa:any={uid:"mesa",connector:false,scopes:[],boardIds:[],member:{id:"mesa",role:"admin",active:true,name:"Mesa"}};
let boards:Board[],db:DB,records:Map<string,any>,versions:Map<string,number>;
const getBoard=(name:string)=>boards.find(b=>b.id.endsWith(name))!;
const req=(path:string,body:unknown,method="POST")=>new Request("https://app"+path,{method,body:JSON.stringify(body)});
beforeEach(()=>{boards=marineBoards("2026-12-22T12:00:00Z");records=new Map(boards.map(b=>[`boards/${b.id}`,b]));versions=new Map();db=new DB({}as Env);
 vi.spyOn(db,"get").mockImplementation(async p=>structuredClone(records.get(p)??null));vi.spyOn(db,"versioned").mockImplementation(async p=>records.has(p)?{data:structuredClone(records.get(p)),updateTime:String(versions.get(p)??0)}:null);vi.spyOn(db,"set").mockImplementation(async(p,data)=>{records.set(p,structuredClone(data));});vi.spyOn(db,"getMany").mockImplementation(async paths=>new Map(paths.filter(p=>records.has(p)).map(p=>[p,structuredClone(records.get(p))])));
 vi.spyOn(db,"commit").mockImplementation(async writes=>{for(const w of writes)if((w.create&&records.has(w.path))||(w.updateTime!==undefined&&w.updateTime!==String(versions.get(w.path)??0)))throw new HttpError(409,"Conflito");expect(new Set(writes.map(w=>w.path)).size).toBe(writes.length);for(const w of writes){records.set(w.path,structuredClone(w.data));versions.set(w.path,(versions.get(w.path)??0)+1);}});
});afterEach(()=>vi.restoreAllMocks());
it("QR é gerado e decodificado localmente sem nome ou dado de outra delegação",async()=>{
 const payload=badgePayload("marine-2027-copa-unesp",crypto.randomUUID()),png=await QRCode.toBuffer(payload,{width:256,margin:2}),{PNG}=createRequire(import.meta.url)("pngjs"),image=PNG.sync.read(png),result=decode(new Uint8ClampedArray(image.data),image.width,image.height);
 expect(result?.data).toBe(payload);expect(readBadge(payload)?.boardId).toBe("marine-2027-copa-unesp");expect(payload).not.toContain("Pessoa");
});
it("credenciamento revisa resposta, retorna só a pessoa, recusa outro evento e revoga",async()=>{
 const board=getBoard("copa-unesp"),base=`/boards/${board.id}/event-records`;records.set(`boards/${board.id}/items/form`,{...newItem(board.id,"Inscrição"),id:"form",formResponse:{answers:{},labels:{},submittedAt:""}});
 const body={kind:"participant",data:{name:"Pessoa A",delegation:"Delegação A",sourceItemId:"form"}};
 const created:any=await(await eventOperationsRoute(req(base+"/new",body,"PUT"),db,mesa,base+"/new"))!.json();expect(created.data.sourceItemId).toBe("form");
 const badge:any=await(await eventOperationsRoute(req(`${base}/${created.id}/badge`,{}),db,mesa,`${base}/${created.id}/badge`))!.json();
 const result:any=await(await eventOperationsRoute(req(base+"/validate",{payload:badge.payload,checkIn:true}),db,mesa,base+"/validate"))!.json();expect(result).toMatchObject({valid:true,participant:{name:"Pessoa A",delegation:"Delegação A"},checkedIn:true});expect(Object.keys(result.participant)).toEqual(["name","delegation"]);
 const other=`/boards/${getBoard("inter").id}/event-records/validate`;await expect(eventOperationsRoute(req(other,{payload:badge.payload}),db,mesa,other)).rejects.toMatchObject({status:400});
 await eventOperationsRoute(req(`${base}/${created.id}/badge`,{},"DELETE"),db,mesa,`${base}/${created.id}/badge`);await expect(eventOperationsRoute(req(base+"/validate",{payload:badge.payload}),db,mesa,base+"/validate")).rejects.toMatchObject({status:404});
});
it("evento mantém ficha privada da equipe e índices não podem burlar controles",async()=>{
 const board=getBoard("copa-unesp"),base=`/boards/${board.id}/event-records`,actor={...mesa,uid:"marketing",member:{...mesa.member,role:"member",department:"Marketing"}};
 await expect(eventOperationsRoute(req(base+"/bus",{kind:"bus",data:{}},"PUT"),db,actor,base+"/bus")).rejects.toMatchObject({status:403});
 await eventOperationsRoute(req(base+"/bus",{kind:"bus",data:{company:"Empresa",plate:"ABC1D23",driverName:"Pessoa de teste",driverDocument:"DOCUMENTO PRIVADO",driverLicense:"CNH PRIVADA",contact:"",authorizationNotes:"a confirmar"}},"PUT"),db,mesa,base+"/bus");
 const index=[...records.values()].find(i=>i.managedRecord);expect(index.description).not.toContain("DOCUMENTO PRIVADO");expect(index.description).not.toContain("CNH PRIVADA");await expect(saveItem(db,mesa,board,index.id,{...index,name:"Burlar"})).rejects.toMatchObject({status:403});
});
async function setupProduct(stock=2){const board=getBoard("dir-produtos"),base=`/boards/${board.id}/products`;await productsRoute(req(base+"/variants/v",{variant:{name:"Uniforme",size:"M",stock,priceCents:5000,costCents:3000,fabric:"",deliveryDue:""},reason:"Contagem inicial"},"PUT"),db,mesa,base+"/variants/v");const order:any=await(await productsRoute(req(base+"/orders",{variantId:"v",quantity:2,customer:"Pessoa",sourceItemId:""}),db,mesa,base+"/orders"))!.json();return{board,base,order};}
it("pedido não baixa estoque até pessoa confirmar; repetição não duplica e margem usa preço configurado",async()=>{
 const{board,base,order}=await setupProduct();expect(records.get(`boards/${board.id}/productVariants/v`).stock).toBe(2);
 await expect(productsRoute(req(`${base}/orders/${order.id}/payment`,{confirmed:true}),db,{...mesa,connector:true},`${base}/orders/${order.id}/payment`)).rejects.toMatchObject({status:403});
 await productsRoute(req(`${base}/orders/${order.id}/payment`,{confirmed:true}),db,mesa,`${base}/orders/${order.id}/payment`);await productsRoute(req(`${base}/orders/${order.id}/payment`,{confirmed:true}),db,mesa,`${base}/orders/${order.id}/payment`);
 expect(records.get(`boards/${board.id}/productVariants/v`).stock).toBe(0);const paid=records.get(`boards/${board.id}/productOrders/${order.id}`);expect(paid.confirmedBy).toBe("mesa");expect(productMargin([paid])).toEqual({revenue:10000,margin:4000});
});
it("estoque insuficiente e preço indefinido recusam pagamento/pedido sem efeitos parciais",async()=>{
 const{board,base,order}=await setupProduct(1);await expect(productsRoute(req(`${base}/orders/${order.id}/payment`,{confirmed:true}),db,mesa,`${base}/orders/${order.id}/payment`)).rejects.toMatchObject({status:409});expect(records.get(`boards/${board.id}/productVariants/v`).stock).toBe(1);expect(records.get(`boards/${board.id}/productOrders/${order.id}`).status).toBe("aguardando Pix");records.get(`boards/${board.id}/productVariants/v`).priceCents=null;await expect(productsRoute(req(base+"/orders",{variantId:"v",quantity:1,customer:"Pessoa",sourceItemId:""}),db,mesa,base+"/orders")).rejects.toMatchObject({status:400});
});
it("pagamentos concorrentes disputam a mesma versão e nunca deixam estoque negativo",async()=>{
 const{board,base,order}=await setupProduct(2),other:any=await(await productsRoute(req(base+"/orders",{variantId:"v",quantity:2,customer:"Outra pessoa",sourceItemId:""}),db,mesa,base+"/orders"))!.json();
 const attempts=await Promise.allSettled([order.id,other.id].map(orderId=>productsRoute(req(`${base}/orders/${orderId}/payment`,{confirmed:true}),db,mesa,`${base}/orders/${orderId}/payment`)));
 expect(attempts.filter(r=>r.status==="fulfilled")).toHaveLength(1);expect(records.get(`boards/${board.id}/productVariants/v`).stock).toBe(0);expect([order.id,other.id].map(orderId=>records.get(`boards/${board.id}/productOrders/${orderId}`).status).filter(status=>status==="pago")).toHaveLength(1);
});
it("repetir a criação com a mesma revisão não duplica nem muda o pedido silenciosamente",async()=>{
 const{base,board}=await setupProduct(),input={operationId:"9a0f44aa-26fb-4a44-852b-301fe3c4610f",variantId:"v",quantity:1,customer:"Pessoa de teste",sourceItemId:""};
 const first:any=await(await productsRoute(req(base+"/orders",input),db,mesa,base+"/orders"))!.json(),second:any=await(await productsRoute(req(base+"/orders",input),db,mesa,base+"/orders"))!.json();expect(first.id).toBe(second.id);expect(first.id).toBe(input.operationId);
 await expect(productsRoute(req(base+"/orders",{...input,quantity:2}),db,mesa,base+"/orders")).rejects.toMatchObject({status:409});expect(records.get(`boards/${board.id}/productOrders/${first.id}`).quantity).toBe(1);
});
it("CSV aceita separadores brasileiros e não arredonda valor inválido nem inventa data",()=>{
 const rows=bankCsv('Data;Descrição;Valor;ID\n04/09/2027;"Entrada, teste";1.000,50;a\n05/09/2027;Despesa;-25,00;b',{date:"Data",description:"Descrição",amount:"Valor",bankId:"ID"});expect(rows[0]).toMatchObject({date:"2027-09-04",amountCents:100050,direction:"entrada"});expect(rows[1]).toMatchObject({amountCents:2500,direction:"saida"});expect(()=>bankCsv('Data;Descrição;Valor\n31/02/2027;Erro;10,00',{date:"Data",description:"Descrição",amount:"Valor"})).toThrow();expect(()=>bankCsv('Data;Descrição;Valor\n04/09/2027;Erro;1234.567',{date:"Data",description:"Descrição",amount:"Valor"})).toThrow();
});
it("saldo cruza meia-noite UTC pelo dia de São Paulo e cache financeiro omite comprovantes",()=>{
 const entry:any={id:"receipt",date:"2026-12-22",description:"Pix de teste",direction:"entrada",amountCents:500,payment:"Pix",category:"Teste",event:"",receipt:"https://private.test/SECRET"};
 expect(statementBalance({asOf:"2026-12-23T02:00:00Z",balanceCents:1000},[entry]).balance).toBeNull();
 const values=new Map<string,string>(),storage={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>{values.set(k,v);},removeItem:(k:string)=>values.delete(k)}as unknown as Storage;
 saveFinanceOffline(storage,mesa.member,getBoard("financeiro"),[entry]);const cache=readOffline(storage,"mesa");expect(cache.boards[0].board.view).toBe("finance");expect(JSON.stringify(cache)).not.toContain("SECRET");expect(readOffline(storage,"outra").boards).toHaveLength(0);clearOffline(storage);expect(values.size).toBe(0);
});
it("prévia não escreve; importar CSV duas vezes não duplica; conta e previsto/real respeitados",async()=>{
 const board=getBoard("financeiro"),path=`/boards/${board.id}/bank-import`,rows=bankCsv('Data;Descrição;Valor;ID\n04/09/2027;Fornecedor;-25,00;bank-1',{date:"Data",description:"Descrição",amount:"Valor",bankId:"ID"}),input={account:"Conta institucional",category:"Quadras",event:"Copa",department:"Esportes",rows};
 const preview:any=await(await budgetRoute(req(path,input),db,mesa,path))!.json();expect(preview.newCount).toBe(1);expect(db.commit).not.toHaveBeenCalled();await budgetRoute(req(path,{...input,confirmed:true,expectedNew:1}),db,mesa,path);const again:any=await(await budgetRoute(req(path,{...input,confirmed:true,expectedNew:0}),db,mesa,path))!.json();expect(again).toEqual({imported:0,duplicates:1});
 const entries=[...records.entries()].filter(([p])=>p.startsWith(`boards/${board.id}/finance/`)).map(([,v])=>v);expect(entries).toHaveLength(1);expect(entries[0].payment).toBe("a confirmar");expect(budgetActual({event:"Copa",category:"Quadras"}as any,entries)).toBe(2500);await expect(budgetRoute(req(path,{...input,account:"Outra conta"}),db,mesa,path)).rejects.toMatchObject({status:409});await expect(budgetRoute(req(path,input),db,{...mesa,member:{...mesa.member,role:"member"}},path)).rejects.toMatchObject({status:403});
});
it("backup restaura estoque/pedidos e índices pesquisáveis não viram demandas ou permissões novas",async()=>{
 const{board}=await setupProduct();const index=[...records.values()].find(i=>i.managedRecord);expect(visibleItems([index])).toHaveLength(0);
 const collectionRows=(path:string)=>[...records].filter(([key])=>key.startsWith(path+"/")&&!key.slice(path.length+1).includes("/")).map(([,value])=>structuredClone(value));
 const collections=Object.fromEntries(boardBackupKinds.map(kind=>[kind,collectionRows(`boards/${board.id}/${kind}`)])),backup=backupSafe({version:1,boards:[board],collections:{[board.id]:collections}});records.clear();versions.clear();vi.spyOn(db,"list").mockImplementation(async(path,n=100)=>collectionRows(path).slice(0,n));
 await restoreBackup(db,backup);expect(records.get(`boards/${board.id}/productVariants/v`).stock).toBe(2);expect(collectionRows(`boards/${board.id}/productOrders`)).toHaveLength(1);expect(records.get(`boards/${board.id}/items/${index.id}`).managedRecord).toEqual(index.managedRecord);
});
