import { z } from "zod";
import { reschedulePlan } from "../shared/dependencies";
import { itemInput, canEditItem, type Item } from "../shared/model";
import { boardAccess, interactive, itemWrite, type Actor } from "./auth";
import { DB, HttpError, id, now } from "./db";
import { saveItem } from "./operations";
import { itemSnapshot } from "../shared/weekly";

export async function dependenciesRoute(request: Request, db: DB, actor: Actor, path: string) {
  const match = path.match(/^\/boards\/([\w-]+)\/reschedule$/);
  if (!match) return null;
  interactive(actor);
  if (request.method !== "POST") throw new HttpError(405, "Método não permitido.");
  const input = z.object({ itemId: z.string().regex(/^[\w-]{1,180}$/), item: itemInput, expectedUpdatedAt: z.string(), apply: z.boolean().default(false), revision: z.number().int().optional() }).parse(await request.json());
  const board = await boardAccess(db, actor, match[1]);
  const graph = await db.versioned<{revision:number}>(`boardRevisions/${board.id}`);
  const rows = await db.versionedPage<Item>(`boards/${board.id}/items`, 1000);
  if (rows.nextPageToken || rows.items.length >= 1000) throw new HttpError(400, "Reprogramação limitada a menos de 1.000 itens por quadro.");
  const previous = rows.items.find(i => i.data.id === input.itemId)?.data;
  if (!previous || previous.updatedAt !== input.expectedUpdatedAt) throw new HttpError(409, "O item mudou. Reabra a prévia.");
  itemWrite(actor, board, previous);
  let changes;
  try { changes = reschedulePlan(rows.items.map(i => i.data), input.itemId, input.item.due ?? ""); }
  catch (e) { throw new HttpError(400, (e as Error).message); }
  if (changes.length > 100) throw new HttpError(400, "Reprograme no máximo 100 sucessores por vez.");
  const canApply = changes.every(change => canEditItem(board,rows.items.find(i=>i.data.id===change.id)!.data,actor.member));
  const revision = graph?.data.revision ?? 0;
  if (!input.apply) return Response.json({ changes, revision, canApply }, { headers: { "Cache-Control": "no-store" } });
  if (!canApply) throw new HttpError(403,"Você não pode reprogramar todos os sucessores. Salve somente o predecessor ou peça à mesa.");
  if (input.revision !== revision) throw new HttpError(409, "A cadeia mudou. Gere outra prévia.");
  const writes = changes.flatMap(change => {
    const row = rows.items.find(i => i.data.id === change.id)!;
    const activityId = id();
    const updated={...row.data,start:change.start,due:change.due,updatedAt:now()};
    return [
      { path: `boards/${board.id}/items/${change.id}`, data: updated, updateTime: row.updateTime },
      { path: `boards/${board.id}/activities/${activityId}`, data: { id: activityId, boardId: board.id, itemId: change.id, changeKind:"updated",before:itemSnapshot(row.data),after:itemSnapshot(updated),text: `Reprogramação confirmada: ${change.beforeStart || "a definir"} / ${change.beforeDue || "a definir"} → ${change.start || "a definir"} / ${change.due || "a definir"}. Predecessor: ${input.itemId}`, author: actor.member.name, createdAt: now() }, create: true },
    ];
  });
  return Response.json(await saveItem(db, actor, board, input.itemId, input.item, true, input.expectedUpdatedAt, { revision, writes }), { headers: { "Cache-Control": "no-store" } });
}
