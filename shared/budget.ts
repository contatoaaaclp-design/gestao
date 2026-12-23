import{z}from"zod";
import{parseCsv}from"./model";
import{parseReais,type FinanceEntry}from"./finance";
export const budgetInput=z.object({event:z.string().trim().min(1).max(120),category:z.string().trim().min(1).max(120),plannedCents:z.number().int().min(0).max(100000000000).nullable(),linkedBoardId:z.string().regex(/^[\w-]{0,180}$/).default(""),linkedItemId:z.string().regex(/^[\w-]{0,180}$/).default("")}).strict().refine(v=>!!v.linkedBoardId===!!v.linkedItemId,"Informe quadro e item juntos.");
export type Budget=z.infer<typeof budgetInput>&{id:string;updatedAt:string};
export type BankRow={bankId:string;date:string;description:string;direction:"entrada"|"saida";amountCents:number;occurrence:number};
export function bankCsv(text:string,mapping:{date:string;description:string;amount:string;bankId?:string;direction?:string}):BankRow[]{
 const separator=(text.split(/\r?\n/)[0].match(/;/g)??[]).length>(text.split(/\r?\n/)[0].match(/,/g)??[]).length?";":",";
 const rows=parseCsv(text,separator),header=rows.shift()??[],at=(row:string[],column?:string)=>column?row[header.indexOf(column)]?.trim()??"":"";
 if(new Set(header).size!==header.length)throw Error("O CSV contém cabeçalhos repetidos. Renomeie as colunas para selecionar sem ambiguidade.");
 for(const key of[mapping.date,mapping.description,mapping.amount])if(!header.includes(key))throw Error("Selecione as colunas de data, descrição e valor do CSV.");
 const counts=new Map<string,number>();const data=rows.filter(row=>row.some(Boolean));if(data.length>200)throw Error("Importe até 200 linhas por lote.");
 return data.map((row,index)=>{
  const rawDate=at(row,mapping.date),br=rawDate.match(/^(\d{2})\/(\d{2})\/(\d{4})$/),date=br?`${br[3]}-${br[2]}-${br[1]}`:rawDate;
  if(!z.iso.date().safeParse(date).success)throw Error(`Linha ${index+2}: data inválida; use DD/MM/AAAA ou AAAA-MM-DD.`);
  const raw=at(row,mapping.amount).replace(/R\$|\s/g,""),negative=raw.startsWith("-"),unsigned=raw.replace(/^[+-]/,"");
  if(!unsigned.includes(",")&&!/^\d{1,3}(?:\.\d{3})+$/.test(unsigned)&&!/^\d+(?:\.\d{1,2})?$/.test(unsigned))throw Error(`Linha ${index+2}: valor com formato ambíguo ou mais de duas casas.`);
  const amountCents=unsigned.includes(",")||/^\d{1,3}(?:\.\d{3})+$/.test(unsigned)?parseReais(unsigned):Math.round(Number(unsigned)*100);
  if(!Number.isSafeInteger(amountCents)||amountCents<=0||amountCents>100000000000)throw Error(`Linha ${index+2}: valor inválido.`);
  const type=at(row,mapping.direction).normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
  const direction:BankRow["direction"]=/saida|debito/.test(type)?"saida":/entrada|credito/.test(type)?"entrada":negative?"saida":"entrada";
  const description=at(row,mapping.description);if(!description||description.length>500)throw Error(`Linha ${index+2}: confira a descrição.`);
  const key=JSON.stringify([date,description,direction,amountCents]),occurrence=counts.get(key)??0;counts.set(key,occurrence+1);
  return{bankId:at(row,mapping.bankId),date,description,direction,amountCents,occurrence};
 });
}
export function budgetActual(budget:Budget,entries:FinanceEntry[]){return entries.filter(e=>e.event===budget.event&&e.category===budget.category&&e.direction==="saida").reduce((total,e)=>total+e.amountCents,0);}
