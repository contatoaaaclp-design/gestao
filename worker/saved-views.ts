import { z } from "zod";
import { viewConfig, type SavedView } from "../shared/saved-views";
import { boardAccess, boardWrite, interactive, type Actor } from "./auth";
import { DB, HttpError, now } from "./db";
export async function savedViewsRoute(request: Request, db: DB, actor: Actor, path: string) {
  const match = path.match(/^\/boards\/([\w-]+)\/saved-views(?:\/([\w-]+))?$/);
  if (!match) return null;
  interactive(actor);
  const board = await boardAccess(db, actor, match[1]);
  const collection = `boards/${board.id}/savedViews`;
  if (request.method === "GET" && !match[2]) return Response.json({ items: (await db.list<SavedView>(collection, 101)).filter(v => v.shared || v.userId === actor.uid) }, { headers: { "Cache-Control": "no-store" } });
  if (!match[2] || !["PUT", "DELETE"].includes(request.method)) throw new HttpError(405, "Método não permitido.");
  const target = `${collection}/${match[2]}`, previous = await db.versioned<SavedView>(target);
  if (previous && previous.data.userId !== actor.uid) { if (!previous.data.shared) throw new HttpError(403, "Visualização de outra pessoa."); boardWrite(actor, board); }
  if (previous?.data.shared) boardWrite(actor, board);
  if (request.method === "DELETE") {
    if (previous) { const activityId = crypto.randomUUID(); await db.removeWithAudit(target, `boards/${board.id}/activities/${activityId}`, { id: activityId, boardId: board.id, text: `Visualização removida: ${previous.data.name}`, author: actor.member.name, createdAt: now() }, previous.updateTime); }
    return Response.json({ ok: true });
  }
  const text = await request.text();
  if (text.length > 20000) throw new HttpError(413, "Visualização muito grande.");
  let raw; try { raw = JSON.parse(text); } catch { throw new HttpError(400, "JSON inválido."); }
  const input = z.object({ name: z.string().trim().min(1).max(80), shared: z.boolean(), config: viewConfig }).strict().parse(raw);
  if (input.shared) boardWrite(actor, board);
  if (!previous && (await db.list(collection, 101)).length >= 100) throw new HttpError(409, "Limite de 100 visualizações por quadro.");
  const result = { ...input, id: match[2], userId: previous?.data.userId ?? actor.uid, updatedAt: now() };
  await db.commit([{ path: target, data: result, ...(previous ? { updateTime: previous.updateTime } : { create: true }) }]);
  return Response.json(result);
}
