import { test, expect } from "@playwright/test";
import { marineBoards } from "../shared/marine";
import { newItem } from "../shared/model";
test("estrutura Marine, diretoria e prazo opcional funcionam no celular", async ({
  page,
}) => {
  const boards = marineBoards("2026-12-20T12:00:00Z");
  const item = {
    ...newItem(boards[0].id, "Demanda de teste", boards[0].groups[0]),
    id: "marine-test",
    department: "Esportes",
  };
  await page.addInitScript(
    ({ boards, item }) => {
      if (!localStorage.getItem("gestao-demo-v1"))
        localStorage.setItem(
          "gestao-demo-v1",
          JSON.stringify({
            boards,
            items: [item],
            comments: [],
            activities: [],
            documents: [],
            automations: [],
            proposals: [],
            attachments: [],
            notifications: [],
            teams: [],
          }),
        );
    },
    { boards, item },
  );
  await page.goto("/demo");
  await expect(page.locator(".board-title h1")).toHaveText(
    "PRIMEIRO SEMESTRE 2027",
  );
  await expect(page.getByLabel("Diretoria de Demanda de teste")).toHaveValue(
    "Esportes",
  );
  await expect(page.getByLabel("Prazo de Demanda de teste")).toHaveValue("");
  await page
    .getByLabel("Diretoria de Demanda de teste")
    .selectOption("Eventos");
  await page.reload();
  await expect(page.getByLabel("Diretoria de Demanda de teste")).toHaveValue(
    "Eventos",
  );
  await page
    .getByRole("button", { name: "Abrir Demanda de teste", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.getByRole("dialog").getByLabel("Diretoria", { exact: true }),
  ).toHaveValue("Eventos");
});
test("visual original restaurado em desktop e celular", async ({page}, testInfo) => {
  await page.goto("/");
  await expect(page.getByRole("heading",{name:/Grandes ideias/})).toBeVisible();
  await expect(page.locator(".marine-landing")).toHaveCount(0);
  expect(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue("--purple").trim())).toBe("#7464ed");
  await page.screenshot({path:`artifacts/design-original-${testInfo.project.name}.png`,fullPage:true});
});

test("link direto para item na lixeira mostra estado claro, restaura e não entra em loop", async ({ page }) => {
  const boards = marineBoards("2026-12-20T12:00:00Z");
  const item = {
    ...newItem(boards[0].id, "Demanda excluída", boards[0].groups[0]),
    id: "trashed-test",
    department: "Esportes",
    deleted: true,
  };
  await page.addInitScript(
    ({ boards, item }) => {
      if (!localStorage.getItem("gestao-demo-v1"))
        localStorage.setItem(
          "gestao-demo-v1",
          JSON.stringify({
            boards, items: [item], comments: [], activities: [], documents: [],
            automations: [], proposals: [], attachments: [], notifications: [], teams: [],
          }),
        );
    },
    { boards, item },
  );
  await page.goto(`/demo?board=${boards[0].id}&item=trashed-test`);
  await expect(page.getByRole("alert")).toContainText("Este item está na lixeira");
  await expect(page.getByRole("alert")).toContainText("Demanda excluída");
  await expect(page.getByRole("button", { name: "Tentar novamente" })).toHaveCount(0);
  // Estado estável: continua o mesmo depois de esperar, sem piscar nem repetir busca.
  await page.waitForTimeout(1200);
  await expect(page.getByRole("alert")).toContainText("Este item está na lixeira");
  await page.getByRole("button", { name: "Restaurar item" }).click();
  await expect(page.getByRole("dialog").getByLabel("Diretoria", { exact: true })).toHaveValue("Esportes");
});

test("link direto para item inexistente mostra erro único, sem tentar novamente", async ({ page }) => {
  await page.goto("/demo?board=projetos&item=nao-existe");
  await expect(page.getByRole("alert")).toContainText("Item não encontrado.");
  await expect(page.getByRole("button", { name: "Tentar novamente" })).toHaveCount(0);
  await page.waitForTimeout(1200);
  await expect(page.getByRole("alert")).toContainText("Item não encontrado.");
  await page.getByRole("button", { name: "Voltar ao quadro" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
