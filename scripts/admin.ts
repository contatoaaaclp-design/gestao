import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { DB, type Env } from "../worker/db";
export async function adminDb() {
  const filename = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!filename)
    throw Error(
      "Defina GOOGLE_APPLICATION_CREDENTIALS com o caminho do JSON da conta de serviço, fora do repositório.",
    );
  const credentials = JSON.parse(await readFile(filename, "utf8"));
  return new DB({
    FIREBASE_PROJECT_ID: credentials.project_id,
    FIREBASE_CLIENT_EMAIL: credentials.client_email,
    FIREBASE_PRIVATE_KEY: credentials.private_key,
    ASSETS: null as any,
    APP_ORIGIN: process.env.APP_ORIGIN ?? "",
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  });
}
async function main() {
  const [command, uid, email, ...name] = process.argv.slice(2);
  if (command !== "provision" || !uid || !email || !name.length)
    throw Error(
      "Uso: npx tsx scripts/admin.ts provision UID EMAIL Nome completo",
    );
  const db = await adminDb();
  const existing = await db.get(`members/${uid}`);
  if (existing)
    throw Error(
      "O membro já existe; altere o perfil por um administrador no aplicativo.",
    );
  await db.set(`members/${uid}`, {
    id: uid,
    email: email.toLowerCase(),
    name: name.join(" "),
    role: "admin",
    active: true,
    capacity: 40,
  });
  console.log("Administrador provisionado.");
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
