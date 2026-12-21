import { z } from "zod";
import { DB, HttpError, id, now } from "./db";
import { type Attachment } from "../shared/model";
function config(db: DB) {
  if (!db.env.SUPABASE_URL || !db.env.SUPABASE_SERVICE_ROLE_KEY)
    throw new HttpError(503, "Configure o Supabase Storage no backend.");
  return { url: db.env.SUPABASE_URL, key: db.env.SUPABASE_SERVICE_ROLE_KEY };
}
export async function storage(db: DB, path: string, init: RequestInit = {}) {
  const c = config(db);
  const res = await fetch(c.url + "/storage/v1" + path, {
    ...init,
    headers: {
      // Modern secret keys authenticate through apikey, not as a user JWT.
      ...(c.key.startsWith("sb_secret_") ? {} : { Authorization: `Bearer ${c.key}` }),
      apikey: c.key,
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
  if (!res.ok)
    throw new HttpError(
      res.status === 429 ? 429 : 400,
      "O armazenamento não concluiu a operação. Confira a configuração e a cota.",
    );
  return res;
}
export async function startUpload(
  db: DB,
  boardId: string,
  itemId: string,
  body: unknown,
) {
  const input = z
    .object({
      name: z.string().min(1).max(240),
      size: z
        .number()
        .int()
        .min(1)
        .max(10 * 1024 * 1024),
      type: z.string().max(120),
    })
    .parse(body);
  if (!(await db.get(`boards/${boardId}/items/${itemId}`)))
    throw new HttpError(404, "Item não encontrado.");
  const fileId = id();
  const safe = input.name.replace(/[^\p{L}\p{N}._-]/gu, "_");
  const path = `${boardId}/${itemId}/${fileId}/${safe}`;
  const result = (await (
    await storage(db, `/object/upload/sign/gestao/${path}`, {
      method: "POST",
      body: "{}",
    })
  ).json()) as any;
  await db.set(`pendingFiles/${fileId}`, {
    id: fileId,
    boardId,
    itemId,
    path,
    name: input.name,
    size: input.size,
    createdAt: now(),
  });
  return {
    id: fileId,
    uploadUrl: result.url?.startsWith("http")
      ? result.url
      : config(db).url + "/storage/v1" + result.url,
    token: result.token,
  };
}
export async function completeUpload(
  db: DB,
  boardId: string,
  itemId: string,
  fileId: string,
) {
  const pending = await db.get<Attachment & { itemId: string }>(
    `pendingFiles/${fileId}`,
  );
  if (!pending || pending.boardId !== boardId || pending.itemId !== itemId)
    throw new HttpError(404, "Upload não encontrado.");
  const info = (await (
    await storage(db, `/object/info/gestao/${pending.path}`)
  ).json()) as any;
  const size = Number(info.metadata?.size ?? info.size);
  if (
    !Number.isFinite(size) ||
    size > 10 * 1024 * 1024 ||
    size !== pending.size
  )
    throw new HttpError(400, "O tamanho do arquivo não confere.");
  await db.set(`boards/${boardId}/attachments/${fileId}`, pending);
  await db.remove(`pendingFiles/${fileId}`);
  return { ok: true };
}
export async function downloadFile(
  db: DB,
  boardId: string,
  itemId: string,
  fileId: string,
) {
  const file = await db.get<Attachment & { itemId: string }>(
    `boards/${boardId}/attachments/${fileId}`,
  );
  if (!file || file.itemId !== itemId)
    throw new HttpError(404, "Arquivo não encontrado.");
  const result = (await (
    await storage(db, `/object/sign/gestao/${file.path}`, {
      method: "POST",
      body: JSON.stringify({ expiresIn: 60 }),
    })
  ).json()) as any;
  return {
    url:
      config(db).url +
      "/storage/v1" +
      result.signedURL +
      "&download=" +
      encodeURIComponent(file.name),
  };
}
