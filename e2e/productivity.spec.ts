import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdir } from "node:fs/promises";

test("comandos rápidos abrem quadros e iniciam criação por teclado", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.locator(".board-title h1")).toBeVisible();
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Comandos rápidos" });
  await dialog.getByLabel("Buscar comando ou quadro").fill("Criar item");
  await dialog.getByLabel("Buscar comando ou quadro").press("Enter");
  await expect(page.getByRole("dialog", { name: "Adicionar item" })).toBeVisible();
  await page.getByRole("button", { name: "Fechar janela", exact: true }).click();
});

test("visualização nomeada restaura filtros e oferece cartões acessíveis", async ({ page }, info) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Cartões", exact: true }).click();
  await page.getByRole("button", { name: "Salvar como…", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Salvar visualização" });
  await dialog.getByLabel("Nome", { exact: true }).fill("Minha operação");
  await dialog.getByRole("button", { name: "Salvar visualização", exact: true }).click();
  await page.getByRole("button", { name: "Quadro principal", exact: true }).click();
  await page.getByLabel("Visualizações salvas").selectOption({ label: "Minha operação · pessoal" });
  await expect(page.locator(".item-cards")).toBeVisible();
  await expect(page.locator(".item-cards article").first()).toContainText("Status");
  const audit = await new AxeBuilder({ page }).analyze();
  expect(audit.violations.filter(v => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
  await mkdir("artifacts/productivity", { recursive: true });
  await page.screenshot({ path: `artifacts/productivity/cards-${info.project.name}.png`, fullPage: true });
  await page.reload();
  await page.getByLabel("Visualizações salvas").selectOption({ label: "Minha operação · pessoal" });
  await expect(page.locator(".item-cards")).toBeVisible();
});

test("lote exige prévia, aplica e permite desfazer", async ({ page }) => {
  await page.goto("/demo");
  await page.getByLabel("Selecionar Definir objetivos do trimestre", { exact: true }).check();
  await page.getByRole("button", { name: "Editar lote…", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Alterar itens em lote" });
  await expect(dialog.getByRole("button", { name: "Confirmar alterações", exact: true })).toBeDisabled();
  await dialog.getByRole("combobox", { name: "Prioridade", exact: true }).selectOption("Urgente");
  await mkdir("artifacts/productivity", { recursive: true });
  await page.screenshot({ path: "artifacts/productivity/batch-before-preview.png", fullPage: true });
  await dialog.getByRole("button", { name: "Gerar prévia", exact: true }).click();
  await expect(dialog).toContainText("Pronto para confirmar");
  await dialog.getByRole("button", { name: "Confirmar alterações", exact: true }).click();
  await expect(dialog).toContainText("Aplicado");
  await dialog.getByRole("button", { name: "Desfazer alterações deste lote", exact: true }).click();
  await expect(dialog).toContainText("1 alterações desfeitas");
});

test("detalhes laterais mostram horário e preservam rascunho ao navegar", async ({ page }, info) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Definir objetivos do trimestre", exact: true }).click();
  const detail = page.getByRole("dialog", { name: "Detalhes do item" });
  await detail.getByLabel("Início do evento", { exact: true }).fill("2027-02-01T10:00");
  await detail.getByLabel("Fim do evento", { exact: true }).fill("2027-02-01T11:00");
  await expect(detail.getByRole("button", { name: "Próximo item →", exact: true })).toBeDisabled();
  await detail.getByRole("button", { name: "Salvar alterações", exact: true }).click();
  await expect(detail.getByRole("button", { name: "Próximo item →", exact: true })).toBeEnabled();
  await mkdir("artifacts/productivity", { recursive: true });
  await page.screenshot({ path: `artifacts/productivity/detail-${info.project.name}.png`, fullPage: true });
  const audit = await new AxeBuilder({ page }).analyze();
  expect(audit.violations.filter(v => ["serious", "critical"].includes(v.impact ?? ""))).toEqual([]);
});
