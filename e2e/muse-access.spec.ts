import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("configura alcance futuro, execução direta e validade sem expiração", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Configurações", exact: true }).click();
  await page.getByRole("button", { name: "Conector Muse", exact: true }).click();
  await expect(page.getByText("Novos quadros não entram automaticamente nesta credencial.")).toBeVisible();
  await page.getByRole("combobox", { name: "Alcance da credencial", exact: true }).selectOption("all");
  await expect(page.getByRole("group", { name: "Quadros autorizados" })).toHaveCount(0);
  await expect(page.getByText(/Novos quadros entram automaticamente/)).toBeVisible();
  await page.getByRole("combobox", { name: "Autorização da API", exact: true }).selectOption("full");
  await expect(page.getByText(/O Muse poderá criar, editar e excluir/)).toContainText("sem confirmação");
  await page.getByRole("combobox", { name: "Validade da credencial", exact: true }).selectOption("never");
  await expect(page.getByRole("button", { name: "Gerar credencial · sem expiração" })).toBeVisible();
  // Demo cannot mint a real credential.
  await expect(page.getByRole("button", { name: "Gerar credencial · sem expiração" })).toBeDisabled();
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations.filter(v => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
  await page.getByRole("combobox", { name: "Autorização da API", exact: true }).selectOption("propose");
  await expect(page.getByText("Alterações são propostas para revisão no Farol.")).toBeVisible();
  await page.getByRole("combobox", { name: "Alcance da credencial", exact: true }).selectOption("selected");
  await expect(page.getByRole("group", { name: "Quadros autorizados" })).toBeVisible();
});

test("oferece autorizações separadas para arquivar e excluir e combina escrita com quadros selecionados e um ano", async ({page})=>{
  await page.goto("/demo");
  await page.getByRole("button",{name:"Configurações",exact:true}).click();
  await page.getByRole("button",{name:"Conector Muse",exact:true}).click();
  const authorization=page.getByRole("combobox",{name:"Autorização da API",exact:true});
  await expect(authorization.locator("option")).toHaveCount(5);
  await authorization.selectOption("direct");
  await expect(page.getByText(/Esta credencial não pode excluir ou arquivar dados/)).toBeVisible();
  await expect(page.getByText("Execução direta autorizada",{exact:true})).toBeVisible();
  await expect(page.getByText(/Exclusões definitivas são irreversíveis/)).toBeVisible();
  await expect(page.getByRole("group",{name:"Quadros autorizados"})).toBeVisible();
  await page.getByRole("combobox",{name:"Validade da credencial",exact:true}).selectOption("365");
  await expect(page.getByRole("button",{name:"Gerar credencial · 365 dias"})).toBeDisabled();
  const axe=await new AxeBuilder({page}).analyze();
  expect(axe.violations.filter(v=>["serious","critical"].includes(v.impact??""))).toEqual([]);
});

test("caixa de entrada mostra nomes atual e novo da proposta de renomeação",async({page})=>{
  await page.goto("/demo");
  await page.evaluate(()=>{
    const state=JSON.parse(localStorage.getItem("gestao-demo-v1")!);
    state.proposals=[{id:"rename-group-test",boardId:state.boards[0].id,itemId:"",userId:state.members[0].id,action:"rename_group",state:"pending",createdAt:"2026-12-22T12:00:00Z",idempotencyKey:"rename-group-test",boardName:state.boards[0].name,itemName:"No calendário e no Monday",payload:{group:"No calendário e no Monday",newName:"Calendário"},before:{group:"No calendário e no Monday",newName:"No calendário e no Monday"},after:{group:"No calendário e no Monday",newName:"Calendário"}}];
    localStorage.setItem("gestao-demo-v1",JSON.stringify(state));
  });
  await page.reload();
  await page.getByRole("button",{name:/Caixa de entrada/}).click();
  await expect(page.getByRole("heading",{name:"Renomear grupo",exact:true})).toBeVisible();
  const row=page.getByRole("row").filter({has:page.getByRole("cell",{name:"Nome do grupo",exact:true})});
  await expect(row.getByRole("cell",{name:"No calendário e no Monday",exact:true})).toBeVisible();
  await expect(row.getByRole("cell",{name:"Calendário",exact:true})).toBeVisible();
  // Demo has no authenticated API: a failed confirmation must leave a visible proposal and error.
  await page.getByRole("button",{name:"Confirmar alteração",exact:true}).click();
  await expect(page.locator(".proposal").getByRole("alert")).toContainText("Entre com sua conta");
  await expect(page.getByRole("heading",{name:"Renomear grupo",exact:true})).toBeVisible();
  const axe=await new AxeBuilder({page}).analyze();
  expect(axe.violations.filter(v=>["serious","critical"].includes(v.impact??""))).toEqual([]);
});

test("link canônico da proposta abre a caixa e preserva o destino após recarregar", async ({ page }) => {
  await page.goto("/demo");
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("gestao-demo-v1")!);
    state.proposals = [{ id: "link-proposal", boardId: "projetos", itemId: "sample-0", userId: "demo", action: "update", state: "pending", createdAt: new Date().toISOString(), idempotencyKey: "link-proposal", payload: { status: "Em andamento" } }];
    localStorage.setItem("gestao-demo-v1", JSON.stringify(state));
  });
  await page.goto("/demo?board=projetos&proposal=link-proposal");
  await expect(page.getByRole("heading", { name: "Caixa de entrada", exact: true })).toBeVisible();
  await expect(page.locator("#proposal-link-proposal")).toBeInViewport();
  await expect(page.getByText(/Válida até/)).toBeVisible();
  await page.reload();
  await expect(page.locator("#proposal-link-proposal")).toBeVisible();
});
