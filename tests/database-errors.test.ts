import { generateKeyPairSync } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { DB, type Env } from "../worker/db";
import { databaseQuotaMessage, dataErrorMessage } from "../shared/errors";

const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
afterEach(() => vi.unstubAllGlobals());

it.each([
  [429, "RESOURCE_EXHAUSTED", 503, databaseQuotaMessage],
  [503, "RESOURCE_EXHAUSTED", 503, databaseQuotaMessage],
  [503, "UNAVAILABLE", 503, "O banco não conseguiu concluir a operação."],
  [412, "FAILED_PRECONDITION", 409, "Os dados mudaram. Atualize e tente novamente."],
])("distingue falha do Firestore %s/%s sem repetir a operação", async (status, code, expected, message) => {
  const transport = vi.fn()
    .mockResolvedValueOnce(Response.json({ access_token: "test-only-service-token" }))
    .mockResolvedValueOnce(Response.json({ error: { status: code, message: "Provider detail" } }, { status: status as number }));
  vi.stubGlobal("fetch", transport);
  const db = new DB({
    FIREBASE_PROJECT_ID: "demo-gestao", FIREBASE_CLIENT_EMAIL: `test-${status}-${code}@example.test`, FIREBASE_PRIVATE_KEY: privateKey,
  } as Env);
  await expect(db.get("members/ana")).rejects.toMatchObject({ status: expected, message });
  expect(transport).toHaveBeenCalledTimes(2);
});

it("mostra a mesma explicação de cota na API e nos listeners Firebase", () => {
  expect(dataErrorMessage(new Error(databaseQuotaMessage), "fallback")).toBe(databaseQuotaMessage);
  expect(dataErrorMessage({ code: "resource-exhausted" }, "fallback")).toBe(databaseQuotaMessage);
  expect(dataErrorMessage({ code: "firestore/resource-exhausted" }, "fallback")).toBe(databaseQuotaMessage);
  expect(dataErrorMessage({ code: "permission-denied" }, "Acesso negado")).toBe("Acesso negado");
  expect(dataErrorMessage(null, "fallback")).toBe("fallback");
});
