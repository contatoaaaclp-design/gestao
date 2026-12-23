import { expect, it, vi } from "vitest";
import handler from "../worker/index";
import type { Env } from "../worker/db";
import { DB } from "../worker/db";

it("redireciona links antigos preservando o caminho e a consulta", async () => {
  const assets = vi.fn();
  const env = { APP_ORIGIN: "https://farol.aaaclp.com", ASSETS: { fetch: assets } } as unknown as Env;
  const response = await handler.fetch(new Request("https://gestao.aaaclp.com/app?board=abc"), env);
  expect(response.status).toBe(308);
  expect(response.headers.get("location")).toBe("https://farol.aaaclp.com/app?board=abc");
  expect(assets).not.toHaveBeenCalled();
});

it("entrega os arquivos normalmente no novo domínio", async () => {
  const assets = vi.fn().mockResolvedValue(new Response("Farol"));
  const env = { APP_ORIGIN: "https://farol.aaaclp.com", ASSETS: { fetch: assets } } as unknown as Env;
  const response = await handler.fetch(new Request("https://farol.aaaclp.com/app"), env);
  expect(await response.text()).toBe("Farol");
  expect(assets).toHaveBeenCalledOnce();
});
it("entrega privacidade pelo asset público sem autenticar ou consultar Firestore", async () => {
  const assets = vi.fn().mockResolvedValue(new Response("<h1>Política de privacidade</h1>", { headers: { "Content-Type": "text/html; charset=utf-8" } }));
  const database = vi.spyOn(DB.prototype, "request");
  try {
    const env = { APP_ORIGIN: "https://farol.aaaclp.com", ASSETS: { fetch: assets } } as unknown as Env;
    const request = new Request("https://farol.aaaclp.com/privacidade");
    const response = await handler.fetch(request, env);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/html");
    expect(assets).toHaveBeenCalledWith(request);
    expect(database).not.toHaveBeenCalled();
  } finally { database.mockRestore(); }
});
