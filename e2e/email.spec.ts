import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { fixture, event, member } from "../tests/email-fixture";
import { emailTemplate } from "../worker/email-queue";
test("preferências de e-mail mostram padrões seguros na demonstração",async({page})=>{
  await page.goto("/demo");await page.getByRole("button",{name:"Configurações",exact:true}).click();
  const panel=page.getByRole("region",{name:"Preferências de e-mail"});await expect(panel).toBeVisible();
  await expect(panel.getByLabel("Propostas aguardando confirmação",{exact:true})).toBeChecked();
  await expect(panel.getByLabel("Vencimentos",{exact:true})).toBeChecked();
  await expect(panel.getByLabel("Demandas atribuídas",{exact:true})).not.toBeChecked();
  await expect(panel.getByRole("button",{name:"Enviar e-mail de teste",exact:true})).toBeDisabled();
});
test("template HTML de e-mail funciona no celular e sem imagens",async({page})=>{
  const crest=await readFile("public/brand/aaaclp-brasao.png");
  const payload=emailTemplate([
    {...event("1"),name:"Confirmar data do amistoso",due:"2027-03-15",responsiblePerson:"Diretoria de Esportes"},
    {...event("2"),name:"Definir orçamento de arbitragem"},
  ],"https://farol.aaaclp.com","contato.aaaclp@gmail.com");
  await page.route("**/brand/aaaclp-brasao.png",route=>route.fulfill({contentType:"image/png",body:crest}));
  await page.setContent(payload.html);
  await expect(page.getByRole("img",{name:"Brasão da AAA XXVI DE NOVEMBRO"})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Propostas aguardando confirmação"})).toBeVisible();
  await expect(page.getByRole("link",{name:"Abrir item no Farol"}).first()).toHaveAttribute("href",/board=.*item=1/);
  await expect(page.getByText("15/03/2027")).toBeVisible();
  await expect(page.getByText("a definir").first()).toBeVisible();
  await expect(page.getByText("contato.aaaclp@gmail.com")).toBeVisible();
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth+1);
  expect(overflow).toBe(false);
  await page.unroute("**/brand/aaaclp-brasao.png");
  await page.route("**/brand/aaaclp-brasao.png",route=>route.abort());
  await page.setContent(payload.html);
  await expect(page.getByAltText("Brasão da AAA XXVI DE NOVEMBRO")).toBeVisible();
  await expect(page.getByText("Confirmar data do amistoso")).toBeVisible();
});
test("evento durável até envio Resend mockado e confirmação sem duplicação",async()=>{
  const f=fixture();await f.register();const e=event("integracao-mock");await f.call("/enqueue",{event:e});
  const batch=[...f.records.values()].find(v=>v.events);batch.next=Date.now()-1;for(const [key,value]of f.records)if(value.id===batch.id)f.records.set(key,batch);
  const originalFetch=globalThis.fetch;const calls:{url:string;body:any}[]=[];
  globalThis.fetch=async(input,init)=>{calls.push({url:String(input),body:JSON.parse(init!.body as string)});return Response.json({id:"resend-mock-only"});};
  try{await f.alarm();f.restart();await f.call("/enqueue",{event:e});await f.alarm();expect(calls).toHaveLength(1);expect(calls[0].url).toBe("https://api.resend.com/emails");expect(calls[0].body.to).toEqual([member.email]);expect(calls[0].body.text).toContain(e.name);expect(calls[0].body.html).toContain("/brand/aaaclp-brasao.png");expect(calls[0].body.html).toContain("Farol · AAA XXVI DE NOVEMBRO");expect([...f.records.values()].some(v=>v.state==="sent")).toBe(true);}finally{globalThis.fetch=originalFetch;}
});
