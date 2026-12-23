import { test, expect } from "@playwright/test";

test.describe("política pública estática", () => {
  test.use({ javaScriptEnabled: false });
  test("responde sem login ou JavaScript e não consulta serviços de dados", async ({ page }, info) => {
    const requests: string[] = [];
    page.on("request", request => requests.push(request.url()));
    const response = await page.goto("/privacidade");
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle("Política de privacidade · Farol");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Política de privacidade");
    await expect(page.getByText("23 de dezembro de 2026", { exact: true })).toBeVisible();
    await expect(page.getByRole("img", { name: "Logo da AAA XXVI DE NOVEMBRO" })).toBeVisible();
    await expect(page.locator("script")).toHaveCount(0);
    expect(requests.some(url => /firestore|firebase|\/api\//i.test(url))).toBe(false);
    expect(requests.every(url => new URL(url).origin === new URL(page.url()).origin)).toBe(true);
    await expect(page.locator("body")).toContainText("drive.file");
    await expect(page.locator("body")).toContainText("não lê Gmail");
    await page.screenshot({ path: info.outputPath("privacidade.png"), fullPage: true });
  });
});

test("entrada e Configurações oferecem o link público de privacidade", async ({ page }) => {
  for (const path of ["/", "/app"]) {
    await page.goto(path);
    await expect(page.locator("footer").getByRole("link", { name: "Privacidade", exact: true })).toHaveAttribute("href", "/privacidade");
  }
  await page.goto("/demo");
  await page.getByRole("button", { name: "Configurações", exact: true }).click();
  const link = page.getByRole("link", { name: "Privacidade", exact: true });
  await expect(link).toHaveAttribute("href", "/privacidade");
  await link.click();
  await expect(page.getByRole("heading", { name: "Política de privacidade", exact: true })).toBeVisible();
});
