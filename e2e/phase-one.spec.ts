import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { DB, HttpError, type Env } from "../worker/db";
import { guestRoute, publicGuest } from "../worker/guest";
import { newItem, type Board } from "../shared/model";

test("painel salva widgets por usuário e atualiza somente quando solicitado",async({page})=>{
  await page.goto("/demo");
  await page.getByRole("button",{name:"Visão geral",exact:true}).click();
  await page.getByRole("button",{name:"Meu painel configurável"}).click();
  await page.getByLabel("Quadro do widget").selectOption("projetos");
  await page.getByLabel("Indicador",{exact:true}).selectOption("status");
  await page.getByRole("button",{name:"Adicionar widget",exact:true}).click();
  await page.getByRole("button",{name:"Atualizar widgets",exact:true}).click();
  await expect(page.locator(".widget-grid article")).toHaveCount(1);
  await expect(page.locator(".widget-grid article")).toContainText("Dados de");
  const axe=await new AxeBuilder({page}).analyze();expect(axe.violations.filter(v=>["critical","serious"].includes(v.impact??""))).toEqual([]);
  await page.getByRole("button",{name:"Meu painel configurável"}).click();await page.getByRole("button",{name:"Meu painel configurável"}).click();
  await expect(page.locator(".widget-grid article")).toHaveCount(1);
});

test("localização guarda endereço, abre mapa e é preservada após recarregar",async({page})=>{
  await page.goto("/demo");
  await page.getByRole("button",{name:"Adicionar coluna",exact:true}).first().click();
  const dialog=page.getByRole("dialog");await dialog.getByLabel("Nome",{exact:true}).fill("Local da Copa");await dialog.getByRole("combobox",{name:"Tipo",exact:true}).selectOption("location");await dialog.getByRole("button",{name:"Adicionar coluna",exact:true}).click();
  const label="Local da Copa de Definir objetivos do trimestre";
  await page.getByLabel(label+" — lugar").fill("Ginásio de teste");await page.getByLabel(label+" — endereço").fill("São Vicente");
  await page.getByLabel(label+" — lugar").locator("..").getByRole("button",{name:"Aplicar localização"}).click();
  await expect(page.getByRole("link",{name:"Abrir mapa"}).first()).toHaveAttribute("href",/openstreetmap.org\/search/);
  await page.reload();await expect(page.getByLabel(label+" — endereço")).toHaveValue("São Vicente");
});

test("dependências exibem prévia e cancelar não altera nenhuma data",async({page})=>{
  await page.goto("/demo");await expect(page.locator(".board-title h1")).toBeVisible();
  await page.evaluate(()=>{const data=JSON.parse(localStorage.getItem("gestao-demo-v1")!);const rows=data.items.filter((i:any)=>i.boardId==="projetos");rows[0].start="2027-09-01";rows[0].due="2027-09-02";rows[1].start="2027-09-03";rows[1].due="2027-09-04";rows[1].dependencies=[rows[0].id];localStorage.setItem("gestao-demo-v1",JSON.stringify(data));});
  await page.reload();await page.getByRole("button",{name:"Definir objetivos do trimestre",exact:true}).click();
  await page.getByLabel("Prazo",{exact:true}).fill("2027-09-05");await page.getByRole("button",{name:"Salvar alterações",exact:true}).click();
  const review=page.getByRole("dialog",{name:"Revisar reprogramação dos sucessores"});await expect(review).toBeVisible();await review.getByRole("button",{name:"Cancelar alteração"}).click();
  const dates=await page.evaluate(()=>JSON.parse(localStorage.getItem("gestao-demo-v1")!).items.filter((i:any)=>["sample-0","sample-1"].includes(i.id)).sort((a:any,b:any)=>a.id.localeCompare(b.id)).map((i:any)=>i.due));expect(dates).toEqual(["2027-09-02","2027-09-04"]);
  await page.getByRole("button",{name:"Salvar alterações",exact:true}).click();await review.getByRole("button",{name:"Confirmar reprogramação"}).click();
  const changed=await page.evaluate(()=>JSON.parse(localStorage.getItem("gestao-demo-v1")!).items.filter((i:any)=>["sample-0","sample-1"].includes(i.id)).sort((a:any,b:any)=>a.id.localeCompare(b.id)).map((i:any)=>i.due));expect(changed).toEqual(["2027-09-05","2027-09-07"]);
});

test("editor salva duas etapas e informa o limite de dez regras",async({page})=>{
  await page.goto("/demo");await page.getByRole("button",{name:"Automatizar",exact:true}).click();const dialog=page.getByRole("dialog");await expect(dialog).toContainText("Limite de 10 regras por quadro");
  await dialog.getByText("Criar receita com até 3 etapas",{exact:true}).click();await dialog.getByLabel("Nome da receita",{exact:true}).fill("Avisar e preparar");await dialog.getByLabel("Texto da notificação",{exact:true}).fill("Revisar entrega");await dialog.getByRole("button",{name:"Adicionar etapa",exact:true}).click();await dialog.getByLabel("Ação da etapa 2",{exact:true}).selectOption("due");await dialog.getByLabel("Dias após a execução",{exact:true}).fill("2");
  await dialog.getByRole("button",{name:"Salvar receita",exact:true}).click();await expect(dialog.getByText("Notificar → Definir prazo",{exact:false})).toBeVisible();
  const axe=await new AxeBuilder({page}).analyze();expect(axe.violations.filter(v=>["critical","serious"].includes(v.impact??""))).toEqual([]);
});

test("offline bloqueia edição e sair remove o cache da conta",async({page,context})=>{
  await page.goto("/demo");await expect(page.locator(".board-title h1")).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>!!localStorage.getItem("farol-offline-v1"))).toBe(true);
  await context.setOffline(true);await expect(page.getByRole("status").filter({hasText:"offline — dados de"})).toBeVisible();await page.getByRole("button",{name:"Definir objetivos do trimestre",exact:true}).click();await expect(page.getByLabel("Nome do item",{exact:true})).toBeDisabled();await page.getByRole("button",{name:"Fechar janela"}).click();
  await page.getByRole("button",{name:"Sair",exact:true}).click();await expect.poll(()=>page.evaluate(()=>localStorage.getItem("farol-offline-v1"))).toBeNull();await context.setOffline(false);
});

test("visão externa usa handler real e recusa o link após revogação",async({page})=>{
  const board={id:"copa",name:"Copa",columns:[],groups:["Novos"],visibility:"team",accessPolicy:"shared",memberIds:[],archived:false} as unknown as Board;
  const mesa:any={uid:"mesa",connector:false,member:{id:"mesa",name:"Mesa",role:"admin",active:true}};
  const records=new Map<string,any>([["boards/copa",board],["members/mesa",mesa.member],["boards/copa/items/item",{...newItem("copa","Quadra confirmada"),id:"item",description:"ANEXO PRIVADO"}]]);
  const db=new DB({APP_ORIGIN:"http://127.0.0.1:5173"} as Env);
  db.get=async<T,>(p:string)=>structuredClone(records.get(p)??null) as T|null;db.versioned=async<T,>(p:string)=>records.has(p)?{data:structuredClone(records.get(p)) as T,updateTime:"v1"}:null;db.commit=async writes=>{for(const w of writes)records.set(w.path,structuredClone(w.data));};db.page=async<T,>()=>({items:[records.get("boards/copa/items/item")] as T[],nextPageToken:""});
  const path="/boards/copa/guest-views";const created:any=await(await guestRoute(new Request("http://app"+path,{method:"POST",body:JSON.stringify({name:"Secretaria de Esporte",expiresAt:new Date(Date.now()+86400000).toISOString(),columns:["name","due"]})}),db,mesa,path))!.json();
  await page.route("**/guest/*",async route=>{try{const result=await publicGuest(new Request(route.request().url()),db,created.url.split("/").at(-1));await route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:await result.text()});}catch(e){if(e instanceof HttpError)await route.fulfill({status:e.status,contentType:"text/plain",body:e.message});else throw e;}});
  await page.goto(created.url);await expect(page.getByText("Quadra confirmada",{exact:true})).toBeVisible();await expect(page.locator("body")).not.toContainText("ANEXO PRIVADO");const axe=await new AxeBuilder({page}).analyze();expect(axe.violations.filter(v=>["critical","serious"].includes(v.impact??""))).toEqual([]);
  await guestRoute(new Request("http://app"+path+"/"+created.view.id,{method:"DELETE"}),db,mesa,path+"/"+created.view.id);await page.reload();await expect(page.locator("body")).toContainText("revogado ou expirado");
});
