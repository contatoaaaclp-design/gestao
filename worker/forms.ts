import { validateColumnValues } from "../shared/columns";
import { z } from "zod";
import { itemSnapshot } from "../shared/weekly";
import { defaultForm, publicFormSchema, validateFormMapping, type PublicForm } from "../shared/forms";
import { csv, newItem, type Board, type Item } from "../shared/model";
import { DB, HttpError, id, now } from "./db";
import { storage } from "./files";

const escape = (v: string) => v.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const html = (title: string, content: string) => new Response(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} — Farol</title><style>body{font:16px system-ui;background:#eef7fb;color:#172e46;margin:0;padding:20px}main{box-sizing:border-box;max-width:640px;margin:4vh auto;background:white;padding:clamp(16px,5vw,36px);border-top:5px solid #176b83;border-radius:12px}label{display:block;margin:20px 0}input,textarea,select{box-sizing:border-box;max-width:100%;width:100%;padding:12px;margin-top:8px;border:1px solid #667b8a;border-radius:6px;font:inherit}input[type=checkbox]{width:auto}small{display:block}button{background:#12566d;color:white;border:0;border-radius:6px;padding:14px 22px;font:inherit}*:focus-visible{outline:3px solid #ad6522;outline-offset:3px}.trap{display:none}p{white-space:pre-wrap}</style></head><body><main><p>FAROL · GESTÃO MARINE</p><h1>${escape(title)}</h1>${content}</main></body></html>`, { headers: {
  "Content-Type": "text/html;charset=utf-8", "Cache-Control": "no-store", "X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
} });

export async function manageForm(db: DB, board: Board, method: string, input: any, origin: string) {
  const boardVersion = await db.versioned<Board>(`boards/${board.id}`);
  if (boardVersion && boardVersion.data.updatedAt !== board.updatedAt) throw new HttpError(409, "O quadro mudou. Reabra o formulário.");
  const responsePath = `formStats/${board.id}`;
  const stats = await db.get<{ count: number }>(responsePath);
  const config = board.publicForm ?? defaultForm(board);
  if (method === "GET") return { config, count: stats?.count ?? 0, url: board.formEnabled && board.formKey ? `${origin}/forms/${board.formKey}` : "" };
  if (method === "DELETE") {
    await db.commit([{ path: `boards/${board.id}`, data: { ...board, formEnabled: false, updatedAt: now() }, ...(boardVersion ? { updateTime: boardVersion.updateTime } : {}) }]);
    if (board.formKey) await db.remove(`forms/${board.formKey}`);
    return { ok: true };
  }
  const next = publicFormSchema.parse(input.config ?? config);
  try { validateFormMapping(next, board); } catch (e) { throw new HttpError(400, (e as Error).message); }
  const key = input.regenerate || !board.formKey ? id() : board.formKey;
  await db.commit([
    { path: `boards/${board.id}`, data: { ...board, publicForm: next, formEnabled: true, formKey: key, updatedAt: now() }, ...(boardVersion ? { updateTime: boardVersion.updateTime } : {}) },
    { path: `forms/${key}`, data: { boardId: board.id, enabled: true } },
  ]);
  if (board.formKey && key !== board.formKey) await db.remove(`forms/${board.formKey}`);
  return { config: next, count: stats?.count ?? 0, url: `${origin}/forms/${key}` };
}

export async function formCsv(db: DB, board: Board) {
  const rows: Item[] = [];
  let token = "";
  do {
    const page = await db.page<Item>(`boards/${board.id}/items`, 100, token);
    rows.push(...page.items.filter(i => i.formResponse));
    token = page.nextPageToken ?? "";
  } while (token);
  // Labels are snapshotted with each submission, including removed fields.
  const columns = new Map<string, string>();
  for (const i of rows) for (const [key, label] of Object.entries(i.formResponse!.labels)) columns.set(key, label);
  return new Response(csv([["Item", "Enviado em", ...columns.values()], ...rows.map(i => [i.name, i.formResponse!.submittedAt, ...[...columns.keys()].map(k => String(i.formResponse!.answers[k] ?? ""))])]), { headers: { "Content-Type": "text/csv;charset=utf-8", "Cache-Control": "no-store", "Content-Disposition": 'attachment; filename="respostas.csv"' } });
}

async function limitedFormData(request: Request) {
  const max = 11 * 1024 * 1024;
  if (Number(request.headers.get("Content-Length")) > max) throw new HttpError(413, "Resposta muito grande.");
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "Resposta vazia.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.byteLength;
    if (size > max) { await reader.cancel(); throw new HttpError(413, "Resposta muito grande."); }
    chunks.push(part.value);
  }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const c of chunks) { bytes.set(c, offset); offset += c.byteLength; }
  return new Response(bytes, { headers: { "Content-Type": request.headers.get("Content-Type") ?? "" } }).formData();
}

export async function publicForm(request: Request, db: DB, key: string, limit: () => Promise<void>) {
  const link = await db.get<any>(`forms/${key}`);
  if (!link?.enabled) throw new HttpError(404, "Formulário indisponível.");
  const board = await db.get<Board>(`boards/${link.boardId}`);
  if (!board?.formEnabled || board.formKey !== key || board.accessPolicy === "mesa" || board.archived || board.readOnly) throw new HttpError(404, "Formulário indisponível.");
  const boardVersion = await db.versioned<Board>(`boards/${board.id}`);
  if (boardVersion && boardVersion.data.updatedAt !== board.updatedAt) throw new HttpError(409, "O formulário mudou. Recarregue a página.");
  const config = board.publicForm ?? defaultForm(board);
  if (!config.open || (config.closesAt && Date.parse(config.closesAt) <= Date.now())) return html(config.title, "<p>O recebimento de respostas está encerrado.</p>");
  if (request.method === "GET") return html(config.title, `<p>${escape(config.description)}</p><form method="POST" enctype="multipart/form-data">${config.fields.map(f => {
    const attrs = `name="${f.id}" id="${f.id}" ${f.required ? "required" : ""} aria-describedby="help-${f.id}"`;
    let control: string;
    if (f.type === "textarea") control = `<textarea ${attrs} maxlength="10000" rows="5"></textarea>`;
    else if (["select", "multiselect"].includes(f.type)) control = `<select ${attrs} ${f.type === "multiselect" ? "multiple" : ""}>${f.type === "select" ? '<option value="">Selecione</option>' : ""}${f.options.map(o => `<option>${escape(o)}</option>`).join("")}</select>`;
    else control = `<input ${attrs} type="${f.type}" ${f.type === "number" ? 'step="any"' : ""} maxlength="10000">`;
    return `<label for="${f.id}">${escape(f.label)}${f.required ? " *" : ""}${control}</label><small id="help-${f.id}">${escape(f.help)}${f.type === "file" ? " Anexo privado, até 10 MB." : ""}</small>`;
  }).join("")}<label class="trap" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label><button>Enviar solicitação</button></form>`);
  if (request.method !== "POST") throw new HttpError(405, "Método não permitido.");
  await limit();
  const data = await limitedFormData(request);
  if (data.get("website")) return html(config.title, `<p>${escape(config.confirmation)}</p>`);
  const item = newItem(board.id, config.title, config.group);
  const answers: Record<string, string | number | boolean> = {}, labels: Record<string, string> = {};
  let file: File | undefined, fileField = "", textSize = 0;
  for (const field of config.fields) {
    labels[field.id] = field.label;
    const raw = data.get(field.id);
    if (field.type === "file") {
      if (raw && typeof raw !== "string" && raw.size) {
        if (raw.size > 10 * 1024 * 1024 || raw.name.length > 240) throw new HttpError(400, "Anexo inválido ou maior que 10 MB.");
        file = raw as File; fileField = field.id; answers[field.id] = raw.name;
      } else if (field.required) throw new HttpError(400, `Preencha ${field.label}.`);
      continue;
    }
    if (raw !== null && typeof raw !== "string") throw new HttpError(400, "Campo inválido.");
    let value: string | number | boolean = typeof raw === "string" ? raw.trim() : "";
    if (field.required && !value) throw new HttpError(400, `Preencha ${field.label}.`);
    if (value.length > (field.target === "name" ? 240 : 10000)) throw new HttpError(400, "Campo muito longo.");
    textSize += value.length;
    if (field.type === "email" && value && !z.email().safeParse(value).success) throw new HttpError(400, "E-mail inválido.");
    if (field.type === "date" && value && !z.iso.date().safeParse(value).success) throw new HttpError(400, "Data inválida.");
    if (field.type === "select" && value && !field.options.includes(value)) throw new HttpError(400, "Seleção inválida.");
    if (field.type === "multiselect") {
      const chosen = data.getAll(field.id);
      if (chosen.some(v => typeof v !== "string" || !field.options.includes(v))) throw new HttpError(400, "Seleção inválida.");
      value = JSON.stringify([...new Set(chosen)]);
    }
    if (field.type === "number" && value !== "") { value = Number(value); if (!Number.isFinite(value)) throw new HttpError(400, "Número inválido."); }
    if (field.type === "checkbox") value = value === "on";
    answers[field.id] = value;
    if (field.target === "name" && value) item.name = String(value);
    else if (field.target === "description") item.description = String(value);
    else if (field.target) item.values[field.target] = value;
  }
  if (textSize > 50000) throw new HttpError(413, "Use até 50.000 caracteres por resposta.");
  try { validateFormMapping(config, board); validateColumnValues(board, item.values); } catch (e) { throw new HttpError(400, (e as Error).message); }
  item.formResponse = { submittedAt: now(), answers, labels };
  item.department = board.department ?? "";
  if (board.module === "service") item.slaHours = 24;
  const writes: { path: string; data: object; create?: boolean; updateTime?: string }[] = [{ path: `boards/${board.id}/items/${item.id}`, data: item, create: true }];
  const eventId=id();
  writes.push({path:`boards/${board.id}/activities/${eventId}`,data:{id:eventId,boardId:board.id,itemId:item.id,changeKind:"created",after:itemSnapshot(item),text:"Item criado por formulário público",author:"Formulário público",createdAt:now()},create:true},{path:`automationEvents/${eventId}`,data:{id:eventId,boardId:board.id,item,previous:null,attempts:0,createdAt:now()},create:true});
  if (boardVersion) writes.push({ path: `boards/${board.id}`, data: boardVersion.data, updateTime: boardVersion.updateTime });
  let uploadedPath = "";
  try {
    if (file) {
      const fileId = id();
      uploadedPath = `${board.id}/${item.id}/${fileId}/${file.name.replace(/[^\p{L}\p{N}._-]/gu, "_")}`;
      // Proxy upload into the private bucket; never issue a public upload or download URL.
      await storage(db, `/object/gestao/${uploadedPath}`, { method: "POST", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file });
      writes.push({ path: `boards/${board.id}/attachments/${fileId}`, data: { id: fileId, boardId: board.id, itemId: item.id, name: file.name, size: file.size, path: uploadedPath, createdAt: now(), formField: fileField }, create: true });
    }
    const statsPath = `formStats/${board.id}`;
    const stats = await db.versioned<{ count: number }>(statsPath);
    writes.push({ path: statsPath, data: { count: (stats?.data.count ?? 0) + 1 }, ...(stats ? { updateTime: stats.updateTime } : { create: true }) });
    await db.commit(writes);
  } catch (e) {
    if (uploadedPath) await storage(db, "/object/gestao", { method: "DELETE", body: JSON.stringify({ prefixes: [uploadedPath] }) }).catch(() => {});
    throw e;
  }
  return html(config.title, `<p role="status">${escape(config.confirmation)}</p>`);
}
