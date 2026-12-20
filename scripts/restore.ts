import { readFile } from "node:fs/promises";
import { adminDb } from "./admin";
// Restore to an empty target only. Never overwrite a running organization.
async function main() {
  const file = process.argv[2];
  if (!file || !process.argv.includes("--apply"))
    throw Error(
      "Uso: npx tsx scripts/restore.ts backup.json --apply (somente projeto vazio).",
    );
  const backup = JSON.parse(await readFile(file, "utf8"));
  if (
    backup.version !== 1 ||
    !Array.isArray(backup.boards) ||
    !backup.collections
  )
    throw Error(
      "Backup inválido ou exportação local sem formato de restauração.",
    );
  const db = await adminDb();
  if ((await db.list("boards", 1)).length)
    throw Error(
      "O destino contém quadros. Use um projeto vazio para restaurar.",
    );
  for (const member of backup.members ?? [])
    await db.set(`members/${member.id}`, member);
  for (const team of backup.teams ?? []) await db.set(`teams/${team.id}`, team);
  for (const board of backup.boards) {
    await db.set(`boards/${board.id}`, board);
    for (const kind of [
      "items",
      "comments",
      "automations",
      "documents",
      "activities",
      "attachments",
    ])
      for (const record of backup.collections[board.id]?.[kind] ?? [])
        await db.set(`boards/${board.id}/${kind}/${record.id}`, record);
  }
  console.log(
    "Dados restaurados. Revalide usuários Firebase Auth e copie os arquivos binários para o bucket de destino.",
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
