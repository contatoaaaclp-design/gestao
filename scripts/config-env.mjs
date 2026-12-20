import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { randomBytes, createPrivateKey } from "node:crypto";
import { fileURLToPath } from "node:url";

const localFile = fileURLToPath(new URL("../.env.local", import.meta.url));
const template = fileURLToPath(new URL("../.env.example", import.meta.url));
if (process.argv[2] === "init") {
  if (existsSync(localFile)) {
    console.log(".env.local já existe. Nenhum valor foi alterado.");
  } else {
    const project = process.argv[3] ?? "";
    if (project && !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project)) throw Error("ID de projeto inválido.");
    let content = readFileSync(template, "utf8");
    content = content.replace(/^VITE_FIREBASE_PROJECT_ID=.*$/m, `VITE_FIREBASE_PROJECT_ID=${project}`)
      .replace(/^FIREBASE_PROJECT_ID=.*$/m, `FIREBASE_PROJECT_ID=${project}`)
      .replace(/^CRON_SECRET=.*$/m, `CRON_SECRET=${randomBytes(32).toString("base64url")}`)
      .replace(/^INTEGRATION_KEY=.*$/m, `INTEGRATION_KEY=${randomBytes(32).toString("base64url")}`);
    writeFileSync(localFile, content, { flag: "wx", mode: 0o600 });
    console.log(".env.local criado com IDs e dois segredos aleatórios. Valores não são exibidos nem enviados ao Git.");
  }
} else if (process.argv[2] === "cloudflare") {
  process.loadEnvFile(localFile);
  const keys = ["FIREBASE_CLIENT_EMAIL", "FIREBASE_PRIVATE_KEY", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "INTEGRATION_KEY", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET", "GITHUB_WEBHOOK_SECRET"];
  if (!process.env.FIREBASE_CLIENT_EMAIL || !process.env.FIREBASE_PRIVATE_KEY) throw Error("Preencha as credenciais Firebase antes de preparar o deploy.");
  const folder = new URL("../.wrangler/", import.meta.url);
  mkdirSync(folder, { recursive: true });
  writeFileSync(new URL("deploy-secrets.json", folder), JSON.stringify(Object.fromEntries(keys.filter(key => process.env[key]).map(key => [key, process.env[key]]))), { mode: 0o600 });
  console.log("Segredos preparados em .wrangler/deploy-secrets.json (ignorado pelo Git), sem exibir valores.");
} else {
  if (existsSync(localFile)) process.loadEnvFile(localFile);
  const required = ["VITE_FIREBASE_API_KEY", "VITE_FIREBASE_AUTH_DOMAIN", "VITE_FIREBASE_PROJECT_ID", "VITE_FIREBASE_APP_ID", "FIREBASE_PROJECT_ID", "FIREBASE_CLIENT_EMAIL", "FIREBASE_PRIVATE_KEY", "APP_ORIGIN", "CRON_SECRET"];
  const errors = required.filter((key) => !process.env[key]?.trim()).map((key) => `Falta preencher ${key}`);
  const env = process.env;
  if (env.FIREBASE_PROJECT_ID && env.VITE_FIREBASE_PROJECT_ID && env.FIREBASE_PROJECT_ID !== env.VITE_FIREBASE_PROJECT_ID) errors.push("Os dois IDs do Firebase devem ser iguais.");
  if (env.APP_ORIGIN) {
    try {
      const origin = new URL(env.APP_ORIGIN);
      if (origin.protocol !== "https:" || origin.origin !== env.APP_ORIGIN) throw Error();
    } catch { errors.push("APP_ORIGIN deve ser uma origem HTTPS sem caminho ou barra final."); }
  }
  if (env.FIREBASE_PRIVATE_KEY) {
    try { createPrivateKey(env.FIREBASE_PRIVATE_KEY.replaceAll("\\n", "\n")); }
    catch { errors.push("FIREBASE_PRIVATE_KEY não contém uma chave privada PEM válida."); }
  }
  if (env.CRON_SECRET && env.CRON_SECRET.length < 32) errors.push("CRON_SECRET deve ter pelo menos 32 caracteres aleatórios.");
  if (env.INTEGRATION_KEY && Buffer.from(env.INTEGRATION_KEY, "base64url").length !== 32) errors.push("INTEGRATION_KEY deve conter 32 bytes em base64url.");
  for (const [key, value] of Object.entries(env)) {
    if (key.startsWith("VITE_") && /PRIVATE_KEY|SERVICE_ROLE|CLIENT_SECRET|CRON_SECRET|INTEGRATION_KEY/.test(key) && value) errors.push(`Remova o segredo do frontend: ${key}`);
  }
  if (errors.length) { console.error(errors.join("\n")); process.exitCode = 1; }
  else console.log("Configuração básica válida. Isso não comprova acesso às contas; teste o login e uma gravação após publicar.");
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) console.log("Anexos: Supabase ainda não configurado.");
}
