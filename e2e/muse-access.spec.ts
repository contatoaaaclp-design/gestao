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
