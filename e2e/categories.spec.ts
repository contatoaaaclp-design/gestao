import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("cria seleção, etiquetas e moeda, filtra, agrupa e altera opção em uso", async ({ page }) => {
  await page.goto("/demo");
  for (const [name, type, options] of [["Modalidade", "select", "Natação\nFutebol"], ["Etiquetas", "tags", "Pago\nCamiseta"], ["Inscrição", "currency", ""]]) {
    await page.getByRole("button", { name: "Adicionar coluna", exact: true }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nome", { exact: true }).fill(name);
    await dialog.getByRole("combobox", { name: "Tipo", exact: true }).selectOption(type);
    if (options) await dialog.getByLabel("Opções (uma por linha)").fill(options);
    await dialog.getByRole("button", { name: "Adicionar coluna", exact: true }).click();
  }
  const itemName = "Definir objetivos do trimestre";
  await page.getByLabel("Modalidade de " + itemName).selectOption("Natação");
  await page.getByLabel("Etiquetas de " + itemName).selectOption(["Pago", "Camiseta"]);
  await page.getByLabel("Inscrição de " + itemName).fill("123.45");
  await page.getByLabel("Inscri\u00e7\u00e3o de " + itemName).press("Tab");
  await expect(page.getByText(/Total Inscrição:/)).toContainText("123,45");
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.filter(v => ["critical", "serious"].includes(v.impact ?? ""))).toEqual([]);
  await page.getByRole("button", { name: "Filtros", exact: true }).click();
  await page.getByLabel("Filtrar Modalidade", { exact: true }).selectOption("Natação");
  await page.getByLabel("Filtrar Etiquetas", { exact: true }).selectOption("Pago");
  await expect(page.getByRole("button", { name: itemName, exact: true })).toBeVisible();
  await page.getByLabel("Agrupar itens").selectOption({ label: "Agrupar por Modalidade" });
  await expect(page.getByRole("heading", { name: "Natação", exact: true })).toBeVisible();
  await expect(page.getByText(/Soma Inscrição:/)).toContainText("123,45");
  await page.getByRole("button", { name: "Kanban", exact: true }).click();
  await expect(page.locator(".kanban section").filter({ hasText: "Natação" }).getByRole("heading", { name: itemName })).toBeVisible();
  await page.getByRole("button", { name: "Quadro principal", exact: true }).click();
  await page.getByLabel("Filtrar Modalidade", { exact: true }).selectOption("");
  await page.getByLabel("Filtrar Etiquetas", { exact: true }).selectOption("");
  await page.getByLabel("Agrupar itens").selectOption("group");
  await page.getByRole("button", { name: "Editar opções de Modalidade", exact: true }).first().click();
  await page.getByLabel("Nome da opção").first().fill("Nado livre");
  await page.getByRole("button", { name: "Salvar opção", exact: true }).first().click();
  await expect(page.getByLabel("Modalidade de " + itemName)).toHaveValue("Nado livre");
  await page.getByRole("button", { name: "Editar opções de Modalidade", exact: true }).first().click();
  page.once("dialog", async d => { expect(d.message()).toContain("1 itens"); await d.accept(); });
  await page.getByRole("button", { name: "Excluir opção", exact: true }).first().click();
  await expect(page.getByLabel("Modalidade de " + itemName)).toHaveValue("");
  await expect(page.getByLabel("Etiquetas de " + itemName)).toHaveValues(["Pago", "Camiseta"]);
  await page.reload();
  await expect(page.getByLabel("Inscrição de " + itemName)).toHaveValue("123.45");
});
