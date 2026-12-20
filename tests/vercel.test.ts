import { afterEach, describe, expect, it, vi } from "vitest";
import handler, { serverEnv } from "../api/index";
import { runScheduled } from "../worker/index";

vi.mock("../worker/index", async (original) => ({
  ...await original<typeof import("../worker/index")>(),
  runScheduled: vi.fn().mockResolvedValue(undefined),
}));

afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

describe("Vercel API", () => {
  it("preserva as rotas e não expõe credenciais no status público", async () => {
    vi.stubEnv("FIREBASE_PROJECT_ID", "demo-gestao");
    vi.stubEnv("FIREBASE_PRIVATE_KEY", "private-test-value");
    const response = await handler.fetch(new Request("https://gestao.example/api/v1/status"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ service: "Gestão", configured: true });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("recusa cron sem segredo, com segredo errado ou método inadequado", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await handler.fetch(new Request("https://gestao.example/api/cron"))).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "test-cron-token");
    expect((await handler.fetch(new Request("https://gestao.example/api/cron", { headers: { authorization: "Bearer wrong" } }))).status).toBe(401);
    expect((await handler.fetch(new Request("https://gestao.example/api/cron", { method: "POST", headers: { authorization: "Bearer test-cron-token" } }))).status).toBe(405);
    expect(runScheduled).not.toHaveBeenCalled();
  });

  it("aguarda o processamento autenticado do agendamento", async () => {
    vi.stubEnv("CRON_SECRET", "test-cron-token");
    vi.stubEnv("FIREBASE_PROJECT_ID", "demo-gestao");
    const response = await handler.fetch(new Request("https://gestao.example/api/cron", { headers: { authorization: "Bearer test-cron-token" } }));
    expect(response.status).toBe(200);
    expect(runScheduled).toHaveBeenCalledWith(expect.objectContaining({ FIREBASE_PROJECT_ID: "demo-gestao" }));
  });

  it("não usa o fallback HTML para endpoints inexistentes", async () => {
    const response = await handler.fetch(new Request("https://gestao.example/api/unknown"));
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect((await serverEnv({}).ASSETS.fetch(new Request("https://gestao.example/app"))).status).toBe(404);
  });
});
