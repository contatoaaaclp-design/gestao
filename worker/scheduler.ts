import { emailEvent, emailOutbox } from "./email";
import { DB, HttpError, now } from "./db";
import { type Board, type Item, type Automation, overdue, localDate, canAccess } from "../shared/model";
import { slaBreached } from "../shared/service";
import { automate, notify } from "./operations";
import { scanGoogleCalendar } from "./google";

type Cursor = { boardAfter?: string; boardId?: string; itemAfter?: string; emailKeys?: Record<string,string> };
export const DEADLINE_BATCH_SIZE = 25;
// A single item may execute ten rules. Reserve room for those calls, the
// checkpoint and an OAuth refresh within Workers Free's 50 subrequests.
const CALL_START_LIMIT = 14;

export async function scanDeadlines(db: DB) {
  const cursor: Cursor = (await db.get<Cursor>("scheduler/deadlines")) ?? {};
  let inspected = 0, visited = 0;
  while (inspected < DEADLINE_BATCH_SIZE && visited < 12 && db.requestCount < CALL_START_LIMIT) {
    const board = cursor.boardId
      ? await db.get<Board>(`boards/${cursor.boardId}`)
      : (await db.scan<Board>("boards", 1, cursor.boardAfter))[0];
    if (!board && !cursor.boardId) {
      cursor.boardAfter = "";
      break; // End of one sweep. Never repeatedly scan a small workspace.
    }
    visited++;
    cursor.boardId = board?.id ?? cursor.boardId;
    if (board && !board.archived) {
      const items = await db.scan<Item>(`boards/${board.id}/items`, DEADLINE_BATCH_SIZE - inspected, cursor.itemAfter);
      let rules: Automation[] | undefined;
      for (const item of items) {
        if (db.requestCount >= CALL_START_LIMIT) break;
        await scanGoogleCalendar(db, board, item);
        const recipient=item.managedRecord?.kind==="oficio"?item.reminderUserId:item.owner;
        if ((board.id.startsWith("marine-")||item.managedRecord?.kind==="oficio") && recipient && item.due && !item.deleted && !item.archived && item.status !== "Feito") {
          const today = localDate(), distance = Math.round((Date.parse(item.due) - Date.parse(today)) / 86400000);
          if ([3, 0, -1].includes(distance)) {
            const key = `deadline-${board.id}-${item.id}-${today}`;
            if (!await db.get(`notifications/${key}`)) {
              const owner = await db.get<import("../shared/model").Member>(`members/${recipient}`);
              if (owner?.active && canAccess(board, owner.id, owner.role, owner.teamIds)) await notify(db, owner.id, board.id, `${distance === 3 ? "Prazo em 3 dias" : distance === 0 ? "Prazo hoje" : "Prazo vencido há 1 dia"}: ${item.name}`, key);
            }
          }
        }
        // Reuse the current scan and snapshot, without another Firestore read.
        if (item.due && !item.deleted && !item.archived && item.status !== "Feito") {
          const distance = Math.round((Date.parse(item.due) - Date.parse(localDate())) / 86400000);
          if (distance === 1 || distance === -1) {
            const event = emailEvent(`deadline-${board.id}-${item.id}-${item.due}-${distance}`, "deadline", board, item);
            const key = `${board.id}/${item.id}`;
            if (event && cursor.emailKeys?.[key] !== event.id) {
              try { await db.commit(emailOutbox(event)); } catch (error) {
                if (!(error instanceof HttpError) || error.status !== 409) throw error;
              }
              (cursor.emailKeys ??= {})[key] = event.id;
            }
          }
        }
        if (!item.managedRecord && overdue(item)) {
          rules ??= await db.list<Automation>(`boards/${board.id}/automations`, 10);
          if (rules.some(rule => rule.enabled && rule.trigger === "overdue"))
            if (await automate(db, board, item, undefined, true, rules) === false) break;
        }
        if (!item.managedRecord && item.owner && slaBreached(item, board)) {
          const runId = `sla-${item.id}-${item.slaHours}`;
          if (!(await db.get(`automationRuns/${runId}`))) {
            await notify(db, item.owner, board.id, "SLA vencido: " + item.name, runId);
            await db.set(`automationRuns/${runId}`, {
              id: runId, boardId: board.id, createdAt: now(), state: "done",
            });
          }
        }
        cursor.itemAfter = item.id;
        inspected++;
      }
      // Save the last completed document, including when a batch stops early.
      if (items.length && (cursor.itemAfter !== items.at(-1)!.id || inspected >= DEADLINE_BATCH_SIZE)) break;
    }
    cursor.boardAfter = cursor.boardId;
    cursor.boardId = "";
    cursor.itemAfter = "";
  }
  await db.set("scheduler/deadlines", cursor);
  return inspected;
}
