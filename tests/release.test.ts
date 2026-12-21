import { expect, it } from "vitest";
import { mkdtemp, mkdir, readFile, writeFile, unlink, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { spawnSync } from "node:child_process";
import { route } from "../worker/index";
import type { Env } from "../worker/db";
it.each([40, 64])("registra publicação com identificador Git de %i caracteres", async (length) => {
  const folder = await mkdtemp(join(tmpdir(), "farol-release-"));
  const docs = join(folder, "docs"), status = join(docs, "STATUS.md");
  await mkdir(docs);
  await writeFile(status, "# Status\n");
  try {
    const commit = "a".repeat(length);
    const result = spawnSync(process.execPath, [resolve("scripts/release.mjs"), "record"], { cwd: folder, env: { ...process.env, RELEASE_COMMIT: commit, RELEASE_DATE: "2026-12-21T12:00:00Z" }, windowsHide: true });
    expect(result.status).toBe(0);
    expect(await readFile(status, "utf8")).toContain(commit);
    expect(await readFile(status, "utf8")).toContain("2026-12-21T12:00:00Z");
  } finally {
    await unlink(status); await rmdir(docs); await rmdir(folder);
  }
});
it("expõe apenas versão pública e data, sem credenciais de publicação", async () => {
  const response = await route(new Request("https://app/api/v1/version"), {
    RELEASE_COMMIT: "a".repeat(40),
    RELEASE_DATE: "2026-12-21T12:00:00Z",
    FIREBASE_PRIVATE_KEY: "never",
    VAPID_PRIVATE_KEY: "never",
  } as Env);
  expect(await response.json()).toEqual({
    commit: "a".repeat(40),
    publishedAt: "2026-12-21T12:00:00Z",
  });
  expect(response.headers.get("Cache-Control")).toBe("no-store");
});
