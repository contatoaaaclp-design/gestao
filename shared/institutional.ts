import{z}from"zod";
const text=(max=500)=>z.string().trim().max(max),date=z.union([z.literal(""),z.iso.date()]);
export const materialInput=z.object({name:text().min(1),unit:z.enum(["item","caixa"]),location:text().min(1),condition:text(3000),notes:text(3000)}).strict();
export const loanInput=z.object({responsible:text(180).min(1),date:z.iso.date(),location:text().min(1),notes:text(1000)}).strict();
export type Material=z.infer<typeof materialInput>&{id:string;boardId:string;updatedAt:string;loan?:z.infer<typeof loanInput>;history:{action:string;responsible:string;date:string;location:string;notes:string;by:string;at:string}[]};
export const officeStatuses=["rascunho","enviado","protocolado","respondido","cancelado"]as const;
export const officeInput=z.object({recipient:text(1000).min(1),subject:text().min(1),body:text(20000).min(1),issuedOn:z.iso.date(),city:text(120).min(1),signatoryName:text(180),signatoryRole:text(180),status:z.enum(officeStatuses),protocolDate:date,responseDue:date,reminderUserId:text(180)}).strict();
export type Office=z.infer<typeof officeInput>&{id:string;boardId:string;number:number;year:number;updatedAt:string;createdBy:string};
export function officeTransition(prior:Office|undefined,next:z.infer<typeof officeInput>){
 if(!prior&&next.status!=="rascunho")throw Error("Crie o ofício como rascunho antes de registrar o envio.");
 if(prior){if(prior.issuedOn.slice(0,4)!==next.issuedOn.slice(0,4))throw Error("O ano da numeração não pode mudar.");
 const allowed:Record<string,string[]>={rascunho:["rascunho","enviado","cancelado"],enviado:["enviado","protocolado","respondido","cancelado"],protocolado:["protocolado","respondido","cancelado"],respondido:["respondido"],cancelado:["cancelado"]};
 if(!allowed[prior.status].includes(next.status))throw Error("Transição de status inválida. Registre envio antes do protocolo.");
 if(prior.status!=="rascunho"&&["recipient","subject","body","issuedOn","city","signatoryName","signatoryRole"].some(key=>(prior as any)[key]!==(next as any)[key]))throw Error("O conteúdo de ofício enviado ou cancelado fica preservado.");}
 if(["enviado","protocolado","respondido"].includes(next.status)&&(!next.signatoryName||!next.signatoryRole))throw Error("Informe quem assina e o cargo antes de registrar o envio.");
 if(next.status==="protocolado"&&!next.protocolDate)throw Error("Informe a data do protocolo.");
 if(next.responseDue&&!next.reminderUserId)throw Error("Escolha a conta que receberá o lembrete do prazo de resposta.");
}
export const retrospectiveInput=z.object({suppliers:text(3000),pricesPaid:text(3000),contacts:text(3000),worked:text(3000),didNotWork:text(3000),attachmentItemId:text(180)}).strict();
export type Retrospective=z.infer<typeof retrospectiveInput>&{id:string;boardId:string;updatedAt:string;closedAt?:string;closedBy?:string};
export const materialUrl=(origin:string,boardId:string,id:string)=>`${origin}/app?board=${encodeURIComponent(boardId)}&material=${encodeURIComponent(id)}`;
