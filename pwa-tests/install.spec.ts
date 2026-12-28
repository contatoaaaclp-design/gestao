import { test, expect, type Page } from "@playwright/test";
async function ready(page: Page) {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Instalar aplicativo", exact: true }),
  ).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise<void>((resolve) =>
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          () => resolve(),
          { once: true },
        ),
      );
  });
}
test("manifesto, ícones e service worker de produção estão disponíveis", async ({
  page,
  request,
}) => {
  await ready(page);
  const manifestUrl = await page
    .locator("link[rel=manifest]")
    .getAttribute("href");
  const response = await request.get(manifestUrl!);
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  expect(manifest).toMatchObject({
    name: "Farol — seu trabalho conectado",
    short_name: "Farol",
    id: "/app",
    lang: "pt-BR",
    start_url: "/app",
    scope: "/",
    display: "standalone",
  });
  for (const icon of manifest.icons) {
    const response = await request.get(icon.src);
    expect(response.ok()).toBe(true);
    expect(response.headers()["content-type"]).toContain("image/png");
    const bytes = await response.body();
    expect(bytes.readUInt32BE(16) + "x" + bytes.readUInt32BE(20)).toBe(
      icon.sizes,
    );
  }
  expect(
    manifest.icons.some((i: { purpose: string }) => i.purpose === "maskable"),
  ).toBe(true);
  const badge = await request.get("/icons/notification-badge-96.png");
  expect(badge.ok()).toBe(true);
  expect(badge.headers()["content-type"]).toContain("image/png");
  const badgeBytes = await badge.body();
  expect([badgeBytes.readUInt32BE(16), badgeBytes.readUInt32BE(20)]).toEqual([96, 96]);
  expect(await page.evaluate(async () => !!(await caches.match("/icons/notification-badge-96.png")))).toBe(true);
  expect(
    await page.locator('link[rel="apple-touch-icon"]').getAttribute("href"),
  ).toBe("/icons/apple-touch-icon.png");
  const script = await (await request.get("/sw.js")).text();
  expect(script).not.toContain("__GESTAO_PWA_BUILD__");
  expect(
    await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL),
  ).toContain("/sw.js");
});
test("abre tela de reconexão sem entregar HTML a chamadas de API", async ({
  page,
  context,
}) => {
  await ready(page);
  await context.setOffline(true);
  await page.goto("/app");
  await expect(
    page.getByRole("heading", {
      name: "Vamos retomar assim que a conexão voltar.",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Tentar novamente" }),
  ).toBeVisible();
  const api = await page.evaluate(() =>
    fetch("/api/v1/pwa-private-probe").then(
      () => true,
      () => false,
    ),
  );
  expect(api).toBe(false);
  const forms = await page.evaluate(() =>
    fetch("/forms/pwa-private-probe").then(
      () => true,
      () => false,
    ),
  );
  expect(forms).toBe(false);
  await context.setOffline(false);
  await page.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(
    page.getByRole("heading", { name: /Grandes ideias/ }),
  ).toBeVisible();
});
test("não armazena páginas de conta, respostas de API nem formulários no cache", async ({
  page,
}) => {
  await ready(page);
  await page.route("**/api/v1/pwa-private-probe", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: '{"dadoPrivado":"somente-teste"}',
    }),
  );
  expect(
    await page.evaluate(() =>
      fetch("/api/v1/pwa-private-probe").then((r) => r.json()),
    ),
  ).toEqual({ dadoPrivado: "somente-teste" });
  await page.route("**/forms/pwa-private-probe", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: '<!doctype html><html lang="pt-BR"><title>Formulário de teste</title><p>Resposta privada de teste</p></html>',
    }),
  );
  await page.goto("/forms/pwa-private-probe");
  await expect(page.getByText("Resposta privada de teste")).toBeVisible();
  const keys = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      urls.push(...(await cache.keys()).map((r) => new URL(r.url).pathname));
    }
    return urls;
  });
  expect(keys).toContain("/offline.html");
  expect(
    keys.every(
      (path) =>
        path === "/offline.html" ||
        path === "/offline-boards.js" ||
        path === "/manifest.webmanifest" ||
        path.startsWith("/icons/"),
    ),
  ).toBe(true);
});

test("quadro previamente salvo pode ser lido após recarregar offline sem edição", async ({page,context}) => {
  await ready(page);
  await page.evaluate(() => localStorage.setItem("farol-offline-v1",JSON.stringify({userId:"fixture-mesa",boards:[{board:{id:"copa",name:"Copa de teste",columns:[]},savedAt:"2026-12-22T20:00:00Z",items:[{id:"quadra",name:"Conferir quadra",status:"Em andamento",due:"",description:"Endereço a confirmar"}]}]})));
  await context.setOffline(true);
  await page.goto("/app");
  await page.getByText("Copa de teste",{exact:true}).click();
  await expect(page.getByRole("heading",{name:"Conferir quadra",exact:true})).toBeVisible();
  await expect(page.getByText("offline — dados de",{exact:false})).toBeVisible();
  await expect(page.getByText("prazo a definir",{exact:false})).toBeVisible();
  await page.getByRole("button",{name:"Apagar dados offline deste dispositivo"}).click();
  expect(await page.evaluate(()=>localStorage.getItem("farol-offline-v1"))).toBeNull();
  await context.setOffline(false);
});
test("o instalador só é acionado pelo clique e desaparece após a instalação", async ({
  page,
}, info) => {
  test.skip(
    info.project.name === "iphone",
    "No iPhone a instalação é manual pelo Safari.",
  );
  await ready(page);
  await page.evaluate(() => {
    const event = new Event("beforeinstallprompt", { cancelable: true });
    const state = { calls: 0 };
    (window as any).__installationProbe = state;
    Object.defineProperties(event, {
      prompt: {
        value: async () => {
          state.calls++;
        },
      },
      userChoice: { value: Promise.resolve({ outcome: "accepted" }) },
    });
    window.dispatchEvent(event);
  });
  expect(
    await page.evaluate(() => (window as any).__installationProbe.calls),
  ).toBe(0);
  await page
    .getByRole("button", { name: "Instalar aplicativo", exact: true })
    .click();
  expect(
    await page.evaluate(() => (window as any).__installationProbe.calls),
  ).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect(
    page.getByRole("button", { name: "Instalar aplicativo", exact: true }),
  ).toHaveCount(0);
});
test("orienta a instalação pelo Safari no iPhone", async ({ page }, info) => {
  test.skip(
    info.project.name !== "iphone",
    "Instruções específicas do iPhone.",
  );
  await ready(page);
  await page
    .getByRole("button", { name: "Instalar aplicativo", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Instalar o Farol" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByText("Adicionar à Tela de Início", { exact: true }),
  ).toBeVisible();
  await expect(dialog.getByText(/Safari do iPhone/)).toBeVisible();
});
