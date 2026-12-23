import { test, expect } from "@playwright/test";
import { fixture, event, member } from "../tests/email-fixture";
test("preferências de e-mail mostram padrões seguros na demonstração",async({page})=>{
  await page.goto("/demo");await page.getByRole("button",{name:"Configurações",exact:true}).click();
  const panel=page.getByRole("region",{name:"Preferências de e-mail"});await expect(panel).toBeVisible();
  await expect(panel.getByLabel("Propostas aguardando confirmação",{exact:true})).toBeChecked();
  await expect(panel.getByLabel("Vencimentos",{exact:true})).toBeChecked();
  await expect(panel.getByLabel("Demandas atribuídas",{exact:true})).not.toBeChecked();
  await expect(panel.getByRole("button",{name:"Enviar e-mail de teste",exact:true})).toBeDisabled();
});
test("evento durável até envio Resend mockado e confirmação sem duplicação",async()=>{
  const f=fixture();await f.register();const e=event("integracao-mock");await f.call("/enqueue",{event:e});
  const batch=[...f.records.values()].find(v=>v.events);batch.next=Date.now()-1;for(const [key,value]of f.records)if(value.id===batch.id)f.records.set(key,batch);
  const originalFetch=globalThis.fetch;const calls:{url:string;body:any}[]=[];
  globalThis.fetch=async(input,init)=>{calls.push({url:String(input),body:JSON.parse(init!.body as string)});return Response.json({id:"resend-mock-only"});};
  try{await f.alarm();f.restart();await f.call("/enqueue",{event:e});await f.alarm();expect(calls).toHaveLength(1);expect(calls[0].url).toBe("https://api.resend.com/emails");expect(calls[0].body.to).toEqual([member.email]);expect(calls[0].body.text).toContain(e.name);expect([...f.records.values()].some(v=>v.state==="sent")).toBe(true);}finally{globalThis.fetch=originalFetch;}
});
