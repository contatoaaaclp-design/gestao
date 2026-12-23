import type{Office}from"../shared/institutional";
// Browser-only generation; logos are local assets extracted from the association's existing template.
export async function officePdf(record:Office,images:{crest:string;institute:string}){
 const{jsPDF}=await import("jspdf"),doc=new jsPDF({unit:"mm",format:"a4"});let y=66;
 const header=()=>{doc.addImage(images.crest,"PNG",15,10,28,28);doc.setFont("times","bold").setFontSize(12);doc.text("Associação Atlética Acadêmica - XXVI de Novembro",47,20);doc.setFont("helvetica","normal").setFontSize(8);doc.text('Universidade Estadual Paulista "Júlio de Mesquita Filho"',47,26);doc.text("Instituto de Biociências - Campus do Litoral Paulista",47,31);doc.setDrawColor(40).setLineWidth(1.5).line(15,43,195,43);doc.setFont("times","normal").setFontSize(11);doc.text(`Ofício nº ${String(record.number).padStart(3,"0")}/${record.year}`,20,54);};
 const page=()=>{doc.addPage();header();y=66;};
 const line=(value:string,bold=false,size=12)=>{doc.setFont("times",bold?"bold":"normal").setFontSize(size);for(const part of doc.splitTextToSize(value||" ",170)){if(y>252)page();doc.text(part,20,y);y+=size*.45+1;}y+=3;};
 header();const[year,month,day]=record.issuedOn.split("-").map(Number),months=["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
 line(`${record.city}, ${day} de ${months[month-1]} de ${year}.`);line(`Assunto: ${record.subject}`,true,13);line(record.recipient,true);for(const paragraph of record.body.split(/\r?\n/))line(paragraph);if(y>226)page();y+=8;line(record.signatoryName||"Assinatura a definir",true);line(record.signatoryRole||"Cargo a definir",false,11);line("Associação Atlética Acadêmica XXVI de Novembro",false,10);
 const pages=doc.getNumberOfPages();for(let n=1;n<=pages;n++){doc.setPage(n);doc.setDrawColor(120).setLineWidth(.3).line(15,267,195,267);doc.setFont("helvetica","normal").setFontSize(8).setTextColor(40);doc.text("UNESP - Instituto de Biociências - Campus do Litoral Paulista",15,274);doc.text("Associação Atlética Acadêmica XXVI de Novembro (AAACLP)",15,279);doc.text("contato.aaaclp@gmail.com",15,284);doc.addImage(images.institute,"PNG",158,273,35,9.5);doc.text(`${n}/${pages}`,195,290,{align:"right"});
  if(["rascunho","cancelado"].includes(record.status)){doc.setTextColor(150).setFontSize(9);doc.text(record.status.toUpperCase(),195,260,{align:"right"});doc.setTextColor(0);}}
 doc.setProperties({title:`Ofício ${record.number}/${record.year} - ${record.subject}`,author:"AAACLP"});return doc;
}
export async function downloadOfficePdf(record:Office){
 const image=async(path:string)=>{const response=await fetch(path);if(!response.ok)throw Error("Não foi possível carregar o timbre local.");return await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;response.blob().then(blob=>reader.readAsDataURL(blob),reject);});};
 const[crest,institute]=await Promise.all([image("/letterhead/aaaclp.png"),image("/letterhead/ib-clp.png")]);const doc=await officePdf(record,{crest,institute});doc.save(`oficio-${record.number}-${record.year}.pdf`);
}
