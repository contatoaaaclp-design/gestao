import { expect, it, vi } from "vitest";
import handler from "../worker/index";
import type { Env } from "../worker/db";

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
