import { emailEvent, emailOutbox } from "./email";
import { DB, HttpError, now } from "./db";
import { type Board, type Item, type Automation, overdue, localDate, canAccess } from "../shared/model";
import { slaBreached } from "../shared/service";
import { automate, notify } from "./operations";
import { scanGoogleCalendar } from "./google";
import { deadlineMilestone } from "../shared/deadline-reminders";
import { departmentAccounts } from "../shared/marine";
import { inboxSignal } from "./inbox-signals";
import type { Member } from "../shared/model";

type Cursor = { boardAfter?: string; boardId?: string; itemAfter?: string; emailKeys?: Record<string,string>; nativeKeys?: Record<string,string> };
export const DEADLINE_BATCH_SIZE = 25;
// A single item may execute ten rules. Reserve room for those calls, the
// checkpoint and an OAuth refresh within Workers Free's 50 subrequests.
const CALL_START_LIMIT = 14;

export async function scanDeadlines(db: DB) {
  const cursor: Cursor = (await db.get<Cursor>("scheduler/deadlines")) ?? {};
  let inspected = 0, visited = 0;
  let members: Member[] | undefined;
  const directory = async () => members ??= await db.list<Member>("members", 100);
  const nativeNotice = async (board: Board, item: Item, event: string, text: string, mesaOnly = false) => {
    const key = `${board.id}/${item.id}/${mesaOnly ? "mesa" : "owner"}`;
    const eventKey = `${event}-${board.id}-${item.id}`;
    if (cursor.nativeKeys?.[key] === eventKey) return;
    let recipients: Member[] = [];
    if (!mesaOnly && item.owner) {
      const owner = await db.get<Member>(`members/${item.owner}`);
      if (owner?.active && canAccess(board, owner.id, owner.role, owner.teamIds)) recipients = [owner];
    }
    if (!recipients.length) {
      const department = mesaOnly ? "Mesa" : item.department || board.department || "Mesa";
      const account = departmentAccounts.find(a => a.department === department);
      recipients = (await directory()).filter(m => m.active && m.department === department &&
        (mesaOnly ? m.role === "admin" : m.email.toLowerCase() === account?.email) && canAccess(board, m.id, m.role, m.teamIds));
    }
    if (!recipients.length) return;
    try {
      await db.commit(recipients.flatMap(m => [{ path: `notifications/${eventKey}-${m.id}`, create: true,
        data: { id: `${eventKey}-${m.id}`, userId: m.id, boardId: board.id, itemId: item.id, text, read: false, pushState: "pending", createdAt: now() } }, inboxSignal(m.id)]));
    } catch (error) { if (!(error instanceof HttpError) || error.status !== 409) throw error; }
    const keys = cursor.nativeKeys ??= {};
    keys[key] = eventKey;
    if (Object.keys(keys).length > 250) delete keys[Object.keys(keys)[0]];
  };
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
        if (db.requestCount >= CALL_START_LIMIT) break;
        const recipient=item.managedRecord?.kind==="oficio"?item.reminderUserId:item.owner;
        if (item.managedRecord?.kind==="oficio" && recipient && item.due && !item.deleted && !item.archived && item.status !== "Feito") {
          const today = localDate(), distance = Math.round((Date.parse(item.due) - Date.parse(today)) / 86400000);
          if ([3, 0, -1].includes(distance)) {
            const key = `deadline-${board.id}-${item.id}-${today}`;
            if (!await db.get(`notifications/${key}`)) {
              const owner = await db.get<import("../shared/model").Member>(`members/${recipient}`);
              if (owner?.active && canAccess(board, owner.id, owner.role, owner.teamIds)) await notify(db, owner.id, board.id, `${distance === 3 ? "Prazo em 3 dias" : distance === 0 ? "Prazo hoje" : "Prazo vencido há 1 dia"}: ${item.name}`, key);
            }
          }
        }
        if (!item.managedRecord && (board.accessPolicy || board.id.startsWith("marine-")) && !item.deleted && !item.archived && item.status !== "Feito") {
          const today = localDate();
          const milestone = item.due ? deadlineMilestone(item.due, today) : null;
          if (milestone) await nativeNotice(board, item, `deadline-${item.due}-${milestone}`,
            `Lembrete: falta ${milestone === "month" ? "1 mês" : milestone === "1" ? "1 dia" : milestone + " dias"} para ${item.name}. Confira se precisa de apoio.`);
          if (item.due && ["Bloqueado", "Parado"].includes(item.status) && Math.round((Date.parse(today) - Date.parse(item.due)) / 86400000) >= 2)
            await nativeNotice(board, item, `escalation-${item.due}`, `Demanda travada após o prazo: ${item.name}. Motivo: ${item.blockedReason || "não informado; registre o motivo no item"}. Próximo passo: ${item.nextStep || "mesa e diretoria devem combinar o destravamento"}.`, true);
          if (!item.due && Date.now() - Date.parse(item.createdAt) >= 7 * 86400000) {
            const week = Math.floor((Date.now() - Date.parse(item.createdAt)) / (7 * 86400000));
            await nativeNotice(board, item, `define-due-${week}`, `Prazo a definir: ${item.name}. Combine uma data com sua diretoria ou registre o próximo passo.`);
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
