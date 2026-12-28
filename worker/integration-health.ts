import { type Actor, admin, boardAccess } from "./auth";
import { DB } from "./db";
import { departmentAccounts } from "../shared/marine";
import { canEditItem, type Member, type Item } from "../shared/model";
import { calendarFingerprint } from "./google";
import { calendarSyncStatus } from "../shared/calendar";

export async function integrationHealth(request: Request, db: DB, actor: Actor, path: string) {
  const queue = path.match(/^\/boards\/([\w-]+)\/google\/queue$/);
  if (queue && request.method === "GET") {
    const board = await boardAccess(db, actor, queue[1]);
    const page = await db.page<Item>(`boards/${board.id}/items`, 50, new URL(request.url).searchParams.get("pageToken") ?? "");
    const items = [];
    for (const item of page.items) {
      if (!item.googleCalendar || item.managedRecord) continue;
      const status = calendarSyncStatus(item, item.googleCalendar.fingerprint === await calendarFingerprint(item));
      if (status.state === "synced" && !status.fallbackReason) continue;
      if (status.state === "not_sent" && !status.error) continue;
      items.push({ id: item.id, name: item.name, ...status, canRetry: !item.deleted && !item.archived && item.status !== "Feito" && canEditItem(board, item, actor.member) });
    }
    return Response.json({ items, nextPageToken: page.nextPageToken, coverage: "page" }, { headers: { "Cache-Control": "no-store" } });
  }
  if (path !== "/integrations/health" || request.method !== "GET") return null;
  admin(actor);
  const members = await db.list<Member>("members", 100);
  const accounts = [];
  for (const account of departmentAccounts) {
    const member = members.find(m => m.active && m.email.toLowerCase() === account.email);
    const connection = member ? await db.get<any>(`integrations/${member.id}-google`) : null;
    const service = (scope: string, lastSync?: string) => ({
      connected: !!connection && !connection.reconnectRequired && !!connection.scopes?.includes(`https://www.googleapis.com/auth/${scope}`),
      lastSync: lastSync ?? null,
    });
    accounts.push({ department: account.department, email: account.email, active: !!member, reconnectRequired: !!connection?.reconnectRequired,
      calendar: { ...service("calendar.events", connection?.lastCalendarSync), error: connection?.calendarError || null, nextAttemptAt: connection?.calendarNextAttemptAt ?? null },
      drive: service("drive.file", connection?.lastDriveSync),
      action: !member ? "Cadastre ou reative a conta institucional." : !connection || connection.reconnectRequired ? "O titular deve conectar sua conta em Configurações → Integrações." : "Consulte os vínculos pendentes no quadro; a consulta não testa o Google em tempo real." });
  }
  return Response.json({ accounts, checkedAt: new Date().toISOString(), liveProviderCheck: false }, { headers: { "Cache-Control": "no-store" } });
}
