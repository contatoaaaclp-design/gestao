import * as Y from "yjs";
import { z } from "zod";
import { type Item, type Document as WorkDocument } from "../shared/model";
import { boardAccess, boardWrite, operational, type Actor } from "./auth";
import { DB, HttpError, id, now } from "./db";
import { presentItems } from "./connector-tracking";

const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export async function connectorProductivity(request: Request, db: DB, actor: Actor, path: string) {
  const match = path.match(/^\/connector\/boards\/([\w-]+)\/(search|items\/([\w-]+)\/context|documents\/([\w-]+)\/text)$/);
  if (!match) return null;
  if (!actor.scopes.includes("read")) throw new HttpError(403, "Consulta não autorizada.");
  const board = await boardAccess(db, actor, match[1]);
  const url = new URL(request.url);
  if (match[2] === "search" && request.method === "GET") {
    const query = z.string().trim().min(2).max(120).parse(url.searchParams.get("q"));
    const page = await db.page<Item>(`boards/${board.id}/items`, 50, url.searchParams.get("pageToken") ?? "");
    const rows = page.items.filter(i => !i.deleted && !i.archived && !i.managedRecord && normalize(`${i.name} ${i.description} ${Object.values(i.values).join(" ")}`).includes(normalize(query)) &&
      ["status", "owner", "department"].every(key => !url.searchParams.has(key) || (i as any)[key] === url.searchParams.get(key)));
    return Response.json({ ...page, items: await presentItems(db, actor, board, rows), coverage: "page", action: "Siga nextPageToken, inclusive em páginas sem resultados." });
  }
  if (match[3] && request.method === "GET") {
    const item = await db.get<Item>(`boards/${board.id}/items/${match[3]}`);
    if (!item || item.deleted || item.managedRecord) throw new HttpError(404, "Demanda indisponível.");
    const [comments, dependencies] = await Promise.all([
      db.queryPage<any>(`boards/${board.id}/comments`, [{ field: "itemId", value: item.id }], 10, url.searchParams.get("commentsCursor") ?? ""),
      db.getMany<Item>(item.dependencies.slice(0, 20).map(key => `boards/${board.id}/items/${key}`)),
    ]);
    return Response.json({ item: (await presentItems(db, actor, board, [item]))[0],
      comments: { items: comments.items.map(c => ({ id: c.id, text: c.text, createdAt: c.createdAt })), nextPageToken: comments.next },
      dependencies: [...dependencies.values()].filter(i => !i.deleted && !i.managedRecord).map(i => ({ id: i.id, name: i.name, status: i.status, due: i.due })),
      dependenciesTruncated: item.dependencies.length > 20 });
  }
  if (match[4]) {
    const documentPath = `boards/${board.id}/documents/${match[4]}`;
    const prior = await db.versioned<WorkDocument>(documentPath);
    const doc = new Y.Doc();
    try {
      if (prior?.data.content) Y.applyUpdate(doc, Uint8Array.from(atob(prior.data.content), c => c.charCodeAt(0)));
      const text = doc.getText("content");
      if (request.method === "GET") {
        if (!prior) throw new HttpError(404, "Documento não encontrado.");
        return Response.json({ id: match[4], title: prior.data.title, text: text.toString(), updatedAt: prior.data.updatedAt, format: "text" });
      }
      if (request.method !== "PUT") throw new HttpError(405, "Use GET ou PUT neste recurso.");
      operational(actor); boardWrite(actor, board);
      if (prior && !request.headers.has("If-Match")) throw new HttpError(428, "Envie If-Match com updatedAt do documento.");
      if (prior && request.headers.get("If-Match") !== prior.data.updatedAt) throw new HttpError(409, "O documento mudou. Consulte-o novamente.");
      const body = await request.text();
      if (new TextEncoder().encode(body).length > 250000) throw new HttpError(413, "Documento muito grande.");
      let raw; try { raw = JSON.parse(body); } catch { throw new HttpError(400, "JSON inválido."); }
      const input = z.object({ title: z.string().trim().min(1).max(240), text: z.string().max(100000) }).strict().parse(raw);
      if (prior?.data.title === input.title && text.toString() === input.text) return Response.json({ id: match[4], ...input, updatedAt: prior.data.updatedAt, format: "text" });
      doc.transact(() => { text.delete(0, text.length); text.insert(0, input.text); });
      const content = btoa(Array.from(Y.encodeStateAsUpdate(doc), b => String.fromCharCode(b)).join(""));
      const updatedAt = new Date(Math.max(Date.now(), Date.parse(prior?.data.updatedAt ?? "") + 1 || 0)).toISOString();
      const activityId = id();
      await db.commit([{ path: documentPath, data: { id: match[4], boardId: board.id, title: input.title, content, updatedAt }, ...(prior ? { updateTime: prior.updateTime } : { create: true }) },
        { path: `boards/${board.id}/activities/${activityId}`, data: { id: activityId, boardId: board.id, text: `Documento atualizado pelo conector: ${input.title}`, author: actor.member.name, createdAt: now() }, create: true }]);
      return Response.json({ id: match[4], ...input, updatedAt, format: "text" }, { status: prior ? 200 : 201 });
    } finally { doc.destroy(); }
  }
  throw new HttpError(405, "Método não permitido.");
}
