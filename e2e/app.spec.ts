import { test, expect } from "@playwright/test";
test("arquiva e restaura um quadro sem manter a seleção antiga", async ({
  page,
}) => {
  await page.goto("/demo");
  await page
    .getByRole("button", { name: "Configurar quadro", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Arquivar quadro", exact: true })
    .click();
  await expect(page.locator(".board-title h1")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Configurações", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Dados e arquivos", exact: true })
    .click();
  await page.getByRole("button", { name: "Restaurar", exact: true }).click();
  await page
    .getByRole("button", { name: "Gestão do trabalho", exact: true })
    .click();
  await expect(page.locator(".board-title h1")).toHaveText(
    "Planejamento da equipe",
  );
});
test("relaciona um cliente e espelha o status em outro quadro", async ({
  page,
}) => {
  await page.goto("/demo");
  await page
    .getByRole("button", { name: "Adicionar coluna", exact: true })
    .first()
    .click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome", { exact: true }).fill("Cliente");
  await dialog
    .getByRole("combobox", { name: "Tipo", exact: true })
    .selectOption("relation");
  await dialog
    .getByRole("combobox", { name: /Quadro relacionado/ })
    .selectOption("comercial");
  await dialog
    .getByRole("button", { name: "Adicionar coluna", exact: true })
    .click();
  await page
    .getByLabel("Cliente de Definir objetivos do trimestre")
    .selectOption("sample-7");
  await expect(
    page.getByLabel("Cliente de Definir objetivos do trimestre"),
  ).toHaveValue("sample-7");
  await page
    .getByRole("button", { name: "Adicionar coluna", exact: true })
    .first()
    .click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome", { exact: true }).fill("Situação do cliente");
  await dialog
    .getByRole("combobox", { name: "Tipo", exact: true })
    .selectOption("mirror");
  await dialog
    .getByRole("combobox", { name: "Coluna de relação", exact: true })
    .selectOption({ label: "Cliente" });
  await dialog
    .getByRole("combobox", { name: "Campo espelhado", exact: true })
    .selectOption("status");
  await dialog
    .getByRole("button", { name: "Adicionar coluna", exact: true })
    .click();
  await expect(
    page.getByLabel("Cliente de Definir objetivos do trimestre"),
  ).toHaveValue("sample-7");
  await expect(
    page
      .getByRole("row")
      .filter({
        has: page.getByRole("button", {
          name: "Definir objetivos do trimestre",
          exact: true,
        }),
      })
      .locator(".mirror-value"),
  ).toHaveText("Em andamento");
});
test("importa CSV e exporta dados do quadro", async ({ page }) => {
  await page.goto("/demo");
  await page.locator("input[type=file]").setInputFiles({
    name: "tarefas.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Nome,Grupo,Status,Prioridade,Responsável,Início,Prazo,Descrição,Estimativa,Minutos\nTarefa importada,Esta semana,Em andamento,Alta,,2026-12-20,2026-12-25,Descrição importada,4,0",
      "utf8",
    ),
  });
  await expect(
    page.getByRole("button", { name: "Tarefa importada", exact: true }),
  ).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Exportar CSV", exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("Planejamento da equipe.csv");
});
test("mantém o foco ao digitar no formulário", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Novo item", exact: true }).click();
  const input = page.getByLabel("Nome", { exact: true });
  await input.click();
  await input.pressSequentially("Planejar com clareza", { delay: 30 });
  await expect(input).toHaveValue("Planejar com clareza");
  await expect(input).toBeFocused();
});
test("página pública e demonstração em português", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Grandes ideias/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Explorar demonstração/ }).click();
  await expect(
    page.getByRole("heading", { name: "Planejamento da equipe", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Demonstração local · dados de exemplo"),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
test("cria e edita uma tarefa, mantém os dados ao recarregar", async ({
  page,
}) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Novo item", exact: true }).click();
  await page
    .getByLabel("Nome", { exact: true })
    .fill("Validar entrega da equipe");
  await page
    .getByRole("button", { name: "Adicionar item", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Detalhes do item" }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("Concluído");
  await page
    .getByLabel("Descrição", { exact: true })
    .fill("Entrega validada no teste de ponta a ponta.");
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(page.getByRole("status")).toContainText("Item salvo.");
  await page.getByRole("button", { name: "Fechar janela" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", {
      name: "Validar entrega da equipe",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Status de Validar entrega da equipe"),
  ).toHaveValue("Concluído");
});
test("navega nos quatro produtos e nas visualizações", async ({ page }) => {
  await page.goto("/demo");
  for (const tab of [
    "Kanban",
    "Calendário",
    "Gantt",
    "Painel",
    "Carga de trabalho",
    "Documentos",
    "Quadro principal",
  ]) {
    await page.getByRole("button", { name: tab, exact: true }).click();
    await expect(page.locator(".board-title h1")).toHaveText(
      "Planejamento da equipe",
    );
  }
  for (const [product, title] of [
    ["CRM e vendas", "Pipeline comercial"],
    ["Desenvolvimento", "Desenvolvimento do produto"],
    ["Atendimento", "Central de atendimento"],
  ]) {
    await page.getByRole("button", { name: product, exact: true }).click();
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
  }
  await page
    .getByRole("button", { name: "Configurações", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Conector Muse", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Converse no Muse. Execute no Gestão." }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Gerar credencial/ }),
  ).toBeDisabled();
});
test("cria um quadro e um documento com persistência", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Criar quadro", exact: true }).click();
  await page.getByLabel("Nome do quadro").fill("Operação de teste");
  await page
    .getByRole("button", { name: "Criar quadro", exact: true })
    .last()
    .click();
  await expect(page.locator(".board-title h1")).toHaveText("Operação de teste");
  await page.getByRole("button", { name: "Documentos", exact: true }).click();
  await page
    .getByRole("button", { name: "Novo documento", exact: true })
    .click();
  await page.getByLabel("Título do documento").fill("Manual de teste");
  await page
    .getByLabel("Conteúdo do documento")
    .fill("Uma entrega com clareza.");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Salvo", exact: true }),
  ).toBeVisible();
});
test("captura a interface sem erro de execução", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/demo");
  await expect(page.locator(".item-table").first()).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("gestao.png"),
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
