import { test, expect } from "@playwright/test";

test("busca abre a tarefa e o link continua funcionando após recarregar", async ({
  page,
}) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Buscar na plataforma" }).click();
  await page
    .getByPlaceholder("Nome de um quadro ou tarefa carregada…")
    .fill("Definir objetivos");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Definir objetivos do trimestre/ })
    .click();
  await expect(page.getByLabel("Nome do item", { exact: true })).toHaveValue(
    "Definir objetivos do trimestre",
  );
  await expect(page).toHaveURL(/board=projetos&item=sample-0/);
  await page.reload();
  await expect(page.getByLabel("Nome do item", { exact: true })).toHaveValue(
    "Definir objetivos do trimestre",
  );
  await page.getByRole("button", { name: "Fechar janela" }).click();
  await page.goBack();
  await expect(page.getByLabel("Nome do item", { exact: true })).toHaveValue(
    "Definir objetivos do trimestre",
  );
  await page.goForward();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("recupera edição e comentário ao fechar e reabrir e permite descartar", async ({
  page,
}) => {
  await page.goto("/demo?board=projetos&item=sample-0");
  await page
    .getByLabel("Nome do item", { exact: true })
    .fill("Rascunho ainda não salvo");
  await page
    .getByLabel("Escrever atualização")
    .fill("Comentário ainda não enviado");
  await page.getByRole("button", { name: "Fechar janela" }).click();
  await page
    .getByRole("button", {
      name: "Definir objetivos do trimestre",
      exact: true,
    })
    .click();
  await expect(page.getByLabel("Nome do item", { exact: true })).toHaveValue(
    "Rascunho ainda não salvo",
  );
  await expect(page.getByLabel("Escrever atualização")).toHaveValue(
    "Comentário ainda não enviado",
  );
  page.once("dialog", (dialog) => dialog.accept());
  await page.reload();
  await expect(page.getByLabel("Nome do item", { exact: true })).toHaveValue(
    "Rascunho ainda não salvo",
  );
  await expect(page.getByLabel("Escrever atualização")).toHaveValue(
    "Comentário ainda não enviado",
  );
  await page.getByRole("button", { name: "Descartar rascunho" }).click();
  await expect(page.getByLabel("Nome do item", { exact: true })).toHaveValue(
    "Definir objetivos do trimestre",
  );
  await expect(page.getByLabel("Escrever atualização")).toBeEmpty();
});

test("o teclado fica no diálogo e Escape devolve o foco", async ({ page }) => {
  await page.goto("/demo");
  const trigger = page.getByRole("button", { name: "Buscar na plataforma" });
  await trigger.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Fechar janela" }).focus();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("dialog").locator(":focus")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("recupera a interface após uma falha de carregamento de tela", async ({
  page,
}) => {
  const chunk = /\/src\/BoardView\.tsx(\?.*)?$/;
  await page.route(chunk, (route) => route.abort());
  await page.goto("/demo");
  await expect(
    page.getByRole("heading", { name: "Não foi possível abrir esta tela." }),
  ).toBeVisible();
  await page.unroute(chunk);
  await page.getByRole("button", { name: "Recarregar aplicativo" }).click();
  await expect(page.locator(".board-title h1")).toHaveText(
    "Planejamento da equipe",
  );
});

test("um link de quadro indisponível explica o problema e permite voltar", async ({
  page,
}) => {
  await page.goto("/demo?board=missing-board&item=old-item");
  await expect(page.getByRole("alert")).toContainText(
    "Este quadro está indisponível",
  );
  await page.getByRole("button", { name: "Abrir meus quadros" }).click();
  await expect(page.locator(".board-title h1")).toHaveText(
    "Planejamento da equipe",
  );
  await expect(page).toHaveURL(/\/demo$/);
});
