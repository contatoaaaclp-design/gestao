import { readFile } from "node:fs/promises";
import { adminDb } from "./admin";
import { type DB } from "../worker/db";
import { pathToFileURL } from "node:url";
import { boardBackupKinds, protectedBackupKinds, backupSafe } from "../shared/backup";
// Restore to an empty target only. Never overwrite a running organization.
export async function restoreBackup(db: DB, backup: any) {
  if (
    backup.version !== 1 ||
    !Array.isArray(backup.boards) ||
    !backup.collections
  )
    throw Error(
      "Backup inválido ou exportação local sem formato de restauração.",
    );
  if ((await db.list("boards", 1)).length)
    throw Error(
      "O destino contém quadros. Use um projeto vazio para restaurar.",
    );
  for (const kind of ["members", "teams", ...protectedBackupKinds, "connectorTokens", "invitations"])
    if ((await db.list(kind, 1)).length) throw Error("O destino contém registros. Use um projeto vazio para restaurar.");
  // Validate all document paths before writing any record.
  const validate = (records: any) => {
    if (!Array.isArray(records)) throw Error("Coleção inválida no backup.");
    const seen = new Set<string>();
    for (const record of records) {
      if (!record || !/^[\w@.+-]{1,180}$/.test(record.id ?? "") || seen.has(record.id)) throw Error("Identificador inválido ou duplicado no backup.");
      seen.add(record.id);
    }
  };
  validate(backup.boards);
  validate(backup.members ?? []);
  validate(backup.teams ?? []);
  for (const board of backup.boards)
    for (const kind of boardBackupKinds) validate(backup.collections[board.id]?.[kind] ?? []);
  for (const kind of protectedBackupKinds) validate(backup.protectedCollections?.[kind] ?? []);
  backup = backupSafe(backup);
  for (const member of backup.members ?? [])
    await db.set(`members/${member.id}`, member);
  for (const team of backup.teams ?? []) await db.set(`teams/${team.id}`, team);
  for (const board of backup.boards) {
    await db.set(`boards/${board.id}`, board);
    for (const kind of boardBackupKinds)
      for (const record of backup.collections[board.id]?.[kind] ?? [])
        await db.set(`boards/${board.id}/${kind}/${record.id}`, record);
  }
  for (const kind of protectedBackupKinds)
    for (const record of backup.protectedCollections?.[kind] ?? []) {
      const id = record.id ?? (kind === "organization" ? "marine-2027" : "");
      if (!/^[\w-]{1,180}$/.test(id))
        throw Error("Identificador inválido no backup protegido.");
      // Backups are paginated, not a global snapshot. Letters may have been issued
      // after this counter page; require a fresh check before issuing any number.
      await db.set(`${kind}/${id}`, kind==="officeCounters"?{...record,legacyReviewed:false}:record);
    }
  return { boards: backup.boards.length };
}
async function main() {
  const file = process.argv[2];
  if (!file || !process.argv.includes("--apply"))
    throw Error(
      "Uso: npx tsx scripts/restore.ts backup.json --apply (somente projeto vazio).",
    );
  await restoreBackup(
    await adminDb(),
    JSON.parse(await readFile(file, "utf8")),
  );
  console.log(
    "Dados restaurados. Revalide usuários Firebase Auth e copie os arquivos binários para o bucket de destino.",
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
