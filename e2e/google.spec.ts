import { test, expect } from "@playwright/test";
import { googleFixture } from "../tests/google-fixture";
import { googleRoute } from "../worker/google";
import { disconnectProvider, integrationStatus } from "../worker/integrations";

test("integrações mostram os dois serviços e não oferecem Gmail nesta etapa", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Configurações", exact: true }).click();
  await page.getByRole("button", { name: "Integrações", exact: true }).click();
  const services = page.getByLabel("Serviços Google");
  await expect(services).toContainText("Agenda: Não conectado"); await expect(services).toContainText("Drive: Não conectado");
  await expect(services).toContainText("Gmail, Contatos, Sheets, Docs e Forms: não habilitados");
});

test("Google mockado: conectar, evento, arquivo, desconectar e reconectar", async () => {
  const f = googleFixture(); const original = globalThis.fetch; globalThis.fetch = f.mockFetch;
  try {
    await f.connect(); expect((await integrationStatus(f.db, f.member.id)).google.drive.connected).toBe(true);
    const call = async (kind: string, method = "POST", body?: unknown) => {
      const req = f.request(kind, method, body);
      return googleRoute(req, f.db, f.actor, new URL(req.url).pathname.replace("/api/v1", ""));
    };
    await call("calendar"); await call("calendar"); expect(f.events.size).toBe(1);
    const file = { operationId: crypto.randomUUID(), name: "teste.txt", type: "text/plain", content: btoa("teste local") };
    const first = await call("drive", "POST", file); const retry = await call("drive", "POST", file);
    expect(await first!.json()).toEqual(await retry!.json()); expect(f.files.size).toBe(2);
    await call("calendar", "DELETE"); expect(f.events.size).toBe(0);
    await disconnectProvider(f.db, f.actor, "google"); expect((await integrationStatus(f.db, f.member.id)).google).toBeUndefined();
    await f.connect(); expect((await integrationStatus(f.db, f.member.id)).google.calendar.connected).toBe(true);
    expect(f.calls.every(c => c.url.startsWith("https://www.googleapis.com/") || c.url.startsWith("https://oauth2.googleapis.com/") || c.url.startsWith("https://openidconnect.googleapis.com/"))).toBe(true);
  } finally { globalThis.fetch = original; }
});
