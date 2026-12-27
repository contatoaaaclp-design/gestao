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

test("item informa Agenda de destino, fallback na mesa e motivo sem oferecer escrita na demo", async ({ page }) => {
  await page.goto("/demo");
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("gestao-demo-v1")!);
    const item = state.items.find((i: any) => i.id === "sample-0");
    item.department = "Esportes";
    item.googleCalendar = { userId: "mesa", eventId: "teste", enabled: true, fingerprint: "", syncState: "synced", intendedDepartment: "Esportes", actualDepartment: "Mesa", fallbackReason: "Agenda de Esportes não conectada. Evento mantido na Agenda da mesa até a conexão da diretoria.", nextAttemptAt: "2027-01-10T12:00:00Z" };
    localStorage.setItem("gestao-demo-v1", JSON.stringify(state));
  });
  await page.goto("/demo?board=projetos&item=sample-0");
  const google = page.getByRole("region", { name: "Google do item" });
  await expect(google).toContainText("Agenda de destino: Esportes");
  await expect(google).toContainText("Evento na Agenda: Mesa");
  await expect(google.getByRole("status")).toContainText("não conectada");
  await expect(google.getByRole("button", { name: "Atualizar / tentar novamente na Agenda" })).toBeDisabled();
});
