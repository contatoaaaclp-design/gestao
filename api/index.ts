import worker, { runScheduled } from "../worker/index";
import type { Env } from "../worker/db";

// Explicit mapping: no server credential is exported to the Vite client.
export function serverEnv(source: NodeJS.ProcessEnv = process.env): Env {
  return {
    ASSETS: { fetch: async () => new Response("Não encontrado.", { status: 404 }) },
    FIREBASE_PROJECT_ID: source.FIREBASE_PROJECT_ID ?? "",
    FIREBASE_CLIENT_EMAIL: source.FIREBASE_CLIENT_EMAIL ?? "",
    FIREBASE_PRIVATE_KEY: source.FIREBASE_PRIVATE_KEY ?? "",
    APP_ORIGIN: source.APP_ORIGIN ?? "",
    SUPABASE_URL: source.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: source.SUPABASE_SERVICE_ROLE_KEY,
    GOOGLE_CLIENT_ID: source.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: source.GOOGLE_CLIENT_SECRET,
    GITHUB_CLIENT_ID: source.GITHUB_CLIENT_ID,
    GITHUB_CLIENT_SECRET: source.GITHUB_CLIENT_SECRET,
    GITHUB_WEBHOOK_SECRET: source.GITHUB_WEBHOOK_SECRET,
    INTEGRATION_KEY: source.INTEGRATION_KEY,
  };
}

export default {
  async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === "/api/cron") {
      const secret = process.env.CRON_SECRET;
      if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`)
        return Response.json({ error: "Não autorizado." }, { status: 401, headers: { "Cache-Control": "no-store" } });
      if (request.method !== "GET")
        return Response.json({ error: "Método não permitido." }, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
      await runScheduled(serverEnv());
      return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    }
    if (!path.startsWith("/api/v1/") && !/^\/forms\/[\w-]+$/.test(path))
      return Response.json({ error: "Não encontrado." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    return worker.fetch(request, serverEnv());
  },
};
