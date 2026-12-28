import { batchInput, type BatchRow } from "../shared/batch";
import { canAccess, type Item, type Member } from "../shared/model";
import { validateColumnValues } from "../shared/columns";
import { boardAccess, itemWrite, operational, type Actor } from "./auth";
import { DB, HttpError, digest } from "./db";
import { saveItem } from "./operations";
import { proposalFingerprint } from "./connector-tracking";

// Each success and its receipt commit together. A lost response can be replayed
// without repeating automations, notifications, or external side effects.
export async function batchRoute(request: Request, db: DB, actor: Actor, path: string) {
  const match = path.match(/^\/(?:connector\/)?boards\/([\w-]+)\/items\/batch$/);
  if (!match || request.method !== "POST") return null;
  operational(actor);
  if (actor.connector && !actor.scopes.includes("read")) throw new HttpError(403, "Consulta não autorizada.");
  const text = await request.text();
  if (new TextEncoder().encode(text).length > 100000) throw new HttpError(413, "Lote muito grande.");
  let raw; try { raw = JSON.parse(text); } catch { throw new HttpError(400, "JSON inválido."); }
  const input = batchInput.parse(raw);
  if (actor.connector && input.patch.archived === true && !actor.scopes.includes("archive") && !actor.scopes.includes("delete")) throw new HttpError(403, "Arquivar exige escopo archive.");
  const board = await boardAccess(db, actor, match[1]);
  const hash = await proposalFingerprint({ items: input.items, patch: input.patch });
  const operation = await digest(`${actor.tokenId ?? actor.uid}:${board.id}:${input.operationId}`);
  const receipts = await db.getMany<{ hash: string; result: BatchRow }>(input.items.map(entry => `batchOperations/${operation}-${entry.itemId}`));
  const items = await db.getMany<Item>(input.items.map(entry => `boards/${board.id}/items/${entry.itemId}`));
  const owner = input.patch.owner ? await db.get<Member>(`members/${input.patch.owner}`) : null;
  const results: BatchRow[] = [];
  let written = false;
  for (const entry of input.items) {
    const receiptPath = `batchOperations/${operation}-${entry.itemId}`;
    try {
      const prior = receipts.get(receiptPath);
      // Always recheck current permission before returning a replayed receipt.
      const item = items.get(`boards/${board.id}/items/${entry.itemId}`);
      if (!item || item.deleted || item.managedRecord) throw new HttpError(404, "Demanda indisponível.");
      itemWrite(actor, board, item);
      if (prior) {
        if (prior.hash !== hash) throw new HttpError(409, "Use outra operação para um lote diferente.");
        results.push(prior.result); continue;
      }
      if (item.updatedAt !== entry.updatedAt) throw new HttpError(409, "A demanda mudou. Gere outra prévia.");
      const after = { ...item, ...input.patch, values: { ...item.values, ...input.patch.values } };
      if (!board.groups.includes(after.group)) throw new HttpError(400, "Grupo inválido.");
      if (after.start && after.due && after.start > after.due) throw new HttpError(400, "Prazo anterior ao início.");
      try { validateColumnValues(board, after.values); } catch (e) { throw new HttpError(400, (e as Error).message); }
      if (input.patch.owner) {
        if (!owner?.active || !canAccess(board, owner.id, owner.role, owner.teamIds) || (actor.member.role !== "admin" && owner.department !== actor.member.department)) throw new HttpError(400, "Responsável inválido para esta diretoria.");
      }
      const keys = Object.keys(input.patch) as (keyof Item)[];
      const result: BatchRow = { itemId: item.id, name: item.name, state: input.apply ? written ? "pending" : "applied" : "ready",
        before: Object.fromEntries(keys.map(k => [k, item[k] ?? null])), after: Object.fromEntries(keys.map(k => [k, after[k] ?? null])),
        calendarAffected: !!item.googleCalendar?.enabled && keys.some(k => ["due", "owner", "status", "archived"].includes(k)) };
      // One mutation per invocation leaves room for validation/audit REST calls
      // on Workers Free. Replay the same operation to drain pending rows.
      if (input.apply && !written) {
        const saved = await saveItem(db, actor, board, item.id, after, true, entry.updatedAt, undefined,
          [{ path: receiptPath, data: { hash, result, createdAt: new Date().toISOString(), userId: actor.uid, boardId: board.id }, create: true }], false, true);
        result.updatedAt = saved.updatedAt;
        written = true;
      }
      results.push(result);
    } catch (e) {
      if (!(e instanceof HttpError)) throw e;
      results.push({ itemId: entry.itemId, name: "", state: "failed", error: e.message, status: e.status });
    }
  }
  return Response.json({ operationId: input.operationId, applied: input.apply, results, atomic: false, hasMore: results.some(r => r.state === "pending") }, { headers: { "Cache-Control": "no-store" } });
}
