import {test,expect} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("ata oferece revisão, exige Agenda e cria só na diretoria confirmada",async({page})=>{
  await page.goto("/demo");await expect(page.locator(".board-title h1")).toBeVisible();
  await page.evaluate(()=>{const data=JSON.parse(localStorage.getItem("gestao-demo-v1")!),base=data.boards[0];data.boards.push({...base,id:"marine-2027-atas",name:"ATAS E REUNIÕES 2027",accessPolicy:"shared",department:""},{...base,id:"sports-test",name:"Esportes de teste",accessPolicy:"department",department:"Esportes",teamIds:["dir-esportes"]});data.items.push({...data.items[0],id:"meeting-test",name:"Ata de teste",boardId:"marine-2027-atas",description:"[Esportes]\n- Consultar quadra",values:{},dependencies:[],parentId:""});localStorage.setItem("gestao-demo-v1",JSON.stringify(data));});
  await page.goto("/demo?board=marine-2027-atas&item=meeting-test");
  await page.getByText("Ata → revisar encaminhamentos",{exact:true}).click();await page.getByRole("button",{name:"Extrair encaminhamentos",exact:true}).click();
  await expect(page.getByLabel("Prazo do encaminhamento 1",{exact:true})).toHaveValue("");await expect(page.getByRole("button",{name:"Confirmar encaminhamentos",exact:true})).toBeDisabled();
  await page.getByLabel("Quadro do encaminhamento 1",{exact:true}).selectOption("sports-test");
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("gestao-demo-v1")!).items.filter((i:any)=>i.boardId==="sports-test").length)).toBe(0);
  const axe=await new AxeBuilder({page}).analyze();expect(axe.violations.filter(v=>["critical","serious"].includes(v.impact??""))).toEqual([]);
  await page.getByLabel("Revisei os encaminhamentos e conferi a Agenda").check();await page.getByRole("button",{name:"Confirmar encaminhamentos",exact:true}).click();await expect(page.getByRole("button",{name:"Encaminhamentos confirmados",exact:true})).toBeDisabled();
  const items=await page.evaluate(()=>JSON.parse(localStorage.getItem("gestao-demo-v1")!).items.filter((i:any)=>i.boardId==="sports-test"));expect(items).toHaveLength(1);expect(items[0]).toMatchObject({name:"Consultar quadra",due:"",owner:"",department:"Esportes",sourceMeetingId:"meeting-test"});
});
test("resumo sob demanda mostra movimento auditado, diretorias sem alteração e exporta Markdown",async({page})=>{
  await page.goto("/demo");await expect(page.locator(".board-title h1")).toBeVisible();
  await page.evaluate(()=>{const data=JSON.parse(localStorage.getItem("gestao-demo-v1")!),i=data.items[0];i.department="Esportes";data.activities.push({id:"week-test",boardId:i.boardId,itemId:i.id,text:"Item atualizado: Em andamento → Feito",author:"Mesa de teste",createdAt:new Date().toISOString()});localStorage.setItem("gestao-demo-v1",JSON.stringify(data));});await page.reload();
  await page.getByRole("button",{name:"Visão geral",exact:true}).click();await page.getByRole("button",{name:"Resumo semanal da gestão",exact:true}).click();await page.getByLabel("Início do resumo (horário local)").fill("2026-01-01T00:00");await page.getByRole("button",{name:"Gerar resumo da semana",exact:true}).click();
  await expect(page.getByLabel("Resumo em Markdown")).toHaveValue(/Concluídos no histórico: Definir objetivos/);await expect(page.getByLabel("Resumo em Markdown")).toHaveValue(/## Eventos\nSem movimentação nesta semana/);
  const axe=await new AxeBuilder({page}).analyze();expect(axe.violations.filter(v=>["critical","serious"].includes(v.impact??""))).toEqual([]);
  const downloaded=page.waitForEvent("download");await page.getByRole("button",{name:"Exportar resumo Markdown",exact:true}).click();expect((await downloaded).suggestedFilename()).toBe("resumo-semanal.md");
});
