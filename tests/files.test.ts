import { afterEach, expect, it, vi } from "vitest";
import { startUpload } from "../worker/files";
import type { DB } from "../worker/db";

afterEach(() => vi.unstubAllGlobals());

it.each(["sb_secret_example", "legacy-service-role-example"])(
  "autentica uploads com o formato de chave %s",
  async (key) => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ url: "/object/upload/sign/gestao/test", token: "upload-token" }));
    vi.stubGlobal("fetch", fetch);
    const db = {
      env: { SUPABASE_URL: "https://project.supabase.co", SUPABASE_SERVICE_ROLE_KEY: key },
      get: vi.fn().mockResolvedValue({ id: "item" }),
      set: vi.fn().mockResolvedValue(undefined),
    } as unknown as DB;
    await startUpload(db, "board", "item", { name: "arquivo.txt", size: 4, type: "text/plain" });
    const headers = new Headers(fetch.mock.calls[0][1].headers);
    expect(headers.get("apikey")).toBe(key);
    expect(headers.get("authorization")).toBe(key.startsWith("sb_secret_") ? null : `Bearer ${key}`);
  },
);
