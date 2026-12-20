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
