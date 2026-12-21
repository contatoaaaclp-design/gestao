import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
export async function recordRelease(commit, date) {
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit) || !Number.isFinite(Date.parse(date)))
    throw Error("Commit/data de publicação inválidos.");
  const status = await readFile("docs/STATUS.md", "utf8");
  const entry = `\n## Publicação registrada\n\nCommit: \`${commit}\` · publicação: ${date} (UTC). Deploy concluído; validação funcional com contas reais continua pendente.\n`;
  await writeFile("docs/STATUS.md", status + entry, "utf8");
}
if (process.argv[2] === "record")
  await recordRelease(process.env.RELEASE_COMMIT, process.env.RELEASE_DATE);
if (process.argv[2] === "prepare") {
  const commit =
    process.env.GITHUB_SHA ||
    execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  await writeFile(
    "public/version.json",
    JSON.stringify({ commit, builtAt: new Date().toISOString() }) + "\n",
  );
}
