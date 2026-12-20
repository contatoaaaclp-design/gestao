import { expect, it } from "vitest";
import { githubWebhook } from "../worker/integrations";
import { DB, type Env } from "../worker/db";
it("recusa eventos sem assinatura antes de acessar o banco", async () => {
  const db = new DB({ GITHUB_WEBHOOK_SECRET: "segredo-de-teste" } as Env);
  await expect(
    githubWebhook(
      new Request("https://example.test", { method: "POST", body: "{}" }),
      db,
    ),
  ).rejects.toMatchObject({ status: 401 });
});
it("aceita um ping assinado pelo provedor", async () => {
  const secret = "segredo-de-teste";
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = Array.from(
    new Uint8Array(
      await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("{}")),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  const result = await githubWebhook(
    new Request("https://example.test", {
      method: "POST",
      body: "{}",
      headers: {
        "X-Hub-Signature-256": "sha256=" + signature,
        "X-GitHub-Event": "ping",
      },
    }),
    new DB({ GITHUB_WEBHOOK_SECRET: secret } as Env),
  );
  expect(result).toEqual({ accepted: true, ignored: true });
});
