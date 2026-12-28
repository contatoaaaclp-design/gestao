import { afterAll, beforeAll, expect, it } from "vitest";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
let runtime: Miniflare;
beforeAll(async () => {
  const bundle = await build({ entryPoints: ["worker/index.ts"], bundle: true, write: false, platform: "browser", format: "esm", target: "es2022", external: ["cloudflare:workers"], logLevel: "silent" });
  runtime = new Miniflare(convertV4MiniflareOptions({ workers: [{ name: "api-productivity-runtime", modules: true, script: bundle.outputFiles[0].text, compatibilityDate: "2026-12-19", bindings: { FIREBASE_PROJECT_ID: "demo-gestao", APP_ORIGIN: "https://farol.example.test" }, outboundService: async () => { throw Error("No external calls allowed in this test"); } }] }));
});
afterAll(async () => { await runtime?.dispose(); });
it("API completa inicializa no workerd com OpenAPI 1.4 e erro estruturado sem autenticação", async () => {
  const schema = await (await runtime.dispatchFetch("http://localhost/api/v1/openapi.json")).json() as any;
  expect(schema.info.version).toBe("1.4.0");
  const response = await runtime.dispatchFetch("http://localhost/api/v1/boards");
  expect(response.status).toBe(401);
  const error = await response.json() as any;
  expect(error).toMatchObject({ code: "AUTHENTICATION_REQUIRED", retryable: false });
  expect(response.headers.get("X-Request-Id")).toBe(error.requestId);
});
