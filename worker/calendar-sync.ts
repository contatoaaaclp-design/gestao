import type { CalendarLink, CalendarReference } from "../shared/calendar";
import { calendarDepartment } from "../shared/calendar";
import { departmentAccounts } from "../shared/marine";
import { canAccess, type Board, type Item, type Member } from "../shared/model";
import { DB, HttpError, digest, now } from "./db";
import { calendarFingerprint, calendarPayload, googleCall } from "./google";
import { providerToken } from "./integrations";

const calendarScope = "https://www.googleapis.com/auth/calendar.events";
const retryAt = (attempt: number) => new Date(Date.now() + Math.min(900, 60 * 2 ** Math.min(attempt, 4)) * 1000).toISOString();
const itemPath = (board: Board, item: Item) => `boards/${board.id}/items/${item.id}`;
const eventPath = (id: string) => `calendar/v3/calendars/primary/events/${id}`;

async function institutionalMember(db: DB, department: string, board: Board) {
  const account = departmentAccounts.find(a => a.department === department);
  if (!account) return null;
  const members = await db.query<Member>("members", [{ field: "department", value: department }], 20);
  return members.find(m => m.active && m.email.toLowerCase() === account.email && canAccess(board, m.id, m.role, m.teamIds)) ?? null;
}
async function calendarToken(db: DB, member: Member | null) {
  if (!member) return null;
  const connection = await db.get<any>(`integrations/${member.id}-google`);
  if (!connection || connection.reconnectRequired || !connection.scopes?.includes(calendarScope)) return null;
  try { return await providerToken(db, member.id, "google"); }
  catch (error) { if (error instanceof HttpError && error.status === 401) return null; throw error; }
}
async function destination(db: DB, board: Board, item: Item) {
  const owner = board.accessPolicy !== "department" && board.accessPolicy !== "mesa" && item.owner
    ? await db.get<Member>(`members/${item.owner}`) : null;
  const intendedDepartment = calendarDepartment(board, item, owner?.active ? owner.department : "");
  const intended = await institutionalMember(db, intendedDepartment, board);
  const intendedToken = await calendarToken(db, intended);
  if (intendedToken) return { member: intended!, accessToken: intendedToken, intendedDepartment, actualDepartment: intendedDepartment, fallbackReason: "" };
  if (intendedDepartment === "Mesa") throw new HttpError(409, "A Agenda da mesa não está conectada. Conecte-a em Configurações → Integrações e tente novamente; nenhum evento foi criado.");
  const mesa = await institutionalMember(db, "Mesa", board);
  const mesaToken = await calendarToken(db, mesa);
  if (!mesaToken) throw new HttpError(409, `A Agenda de ${intendedDepartment} e a Agenda da mesa estão indisponíveis. Conecte uma delas e tente novamente; nenhum evento foi criado.`);
  return { member: mesa!, accessToken: mesaToken, intendedDepartment, actualDepartment: "Mesa",
    fallbackReason: `Agenda de ${intendedDepartment} não conectada. Evento mantido na Agenda da mesa até a conexão da diretoria.` };
}
async function validateReference(db: DB, board: Board, item: Item, ref: CalendarReference) {
  const expected = await digest(`farol:${ref.userId}:${board.id}:${item.id}:${ref.generation ?? 0}`);
  if (ref.eventId !== expected) throw new HttpError(403, "Vínculo de Agenda restaurado ou inválido. Confira o item e recrie o vínculo pela tela.");
  const member = await db.get<Member>(`members/${ref.userId}`);
  const account = departmentAccounts.find(a => a.email === member?.email?.toLowerCase());
  if (!member?.active || !account || member.department !== account.department || !canAccess(board, member.id, member.role, member.teamIds))
    throw new HttpError(403, "A conta da Agenda anterior está indisponível ou perdeu acesso. Reconecte a conta para remover o evento antigo antes de migrar.");
}

/** The reference and migration intent survive timeouts. Delete the old event
 * before creating its replacement; failures retain previous for a safe retry.
 * A per-item CAS lease prevents two workers choosing different calendars. */
export async function syncCalendar(db: DB, board: Board, snapshot: Item) {
  const path = itemPath(board, snapshot), version = await db.versioned<Item>(path);
  if (!version?.data.googleCalendar) throw new HttpError(409, "O item não tem envio à Agenda pendente.");
  const item = version.data, original = item.googleCalendar!;
  if (original.leaseId && Date.parse(original.leaseUntil ?? "") > Date.now()) throw new HttpError(409, "A Agenda deste item já está sendo sincronizada. Aguarde e consulte o estado do item.");
  const leaseId = crypto.randomUUID();
  let link: CalendarLink = { ...original, leaseId, leaseUntil: new Date(Date.now() + 120000).toISOString(), syncState: "syncing", error: "", nextAttemptAt: null };
  await db.patch(path, { googleCalendar: link }, version.updateTime);
  // Re-read before each side effect, and keep concurrent item edits intact.
  const guard = async () => {
    const current = await db.versioned<Item>(path);
    if (!current || current.data.googleCalendar?.leaseId !== leaseId || Date.parse(link.leaseUntil!) <= Date.now())
      throw new HttpError(409, "A sincronização mudou. Consulte o item antes de tentar novamente.");
    if (await calendarFingerprint(current.data) !== await calendarFingerprint(item))
      throw new HttpError(409, "O item mudou durante o envio. A nova atribuição ou data será sincronizada na próxima tentativa.");
    return current;
  };
  const persist = async (patch: Partial<CalendarLink>) => {
    const current = await guard();
    link = { ...link, ...patch };
    await db.patch(path, { googleCalendar: link }, current.updateTime);
    snapshot.googleCalendar = link;
  };
  const remove = async (ref: CalendarReference) => {
    if (!ref.eventId) return;
    await validateReference(db, board, item, ref);
    await guard();
    await googleCall(db, ref.userId, eventPath(ref.eventId), { method: "DELETE" }, [404, 410]);
    await db.patch(`integrations/${ref.userId}-google`, { lastCalendarSync: now(), calendarError: "", calendarNextAttemptAt: null });
  };
  try {
    const removing = !link.enabled || item.deleted || item.archived || item.status === "Feito" || (!item.due && !item.meetingDate && !item.eventStartAt) || board.archived;
    // Finish any previously recorded removal before selecting another target.
    if (link.previous) { await remove(link.previous); await persist({ previous: undefined }); }
    if (removing) {
      if (!link.eventRemoved) await remove(link);
      const syncedAt = now();
      await persist({ eventRemoved: true, syncState: "removed", fingerprint: await calendarFingerprint(item), syncedAt,
        leaseId: "", leaseUntil: "", attempts: 0, nextAttemptAt: null });
      return link;
    }
    const target = await destination(db, board, item);
    if (link.eventId) await validateReference(db, board, item, link);
    if (!link.eventId || link.userId !== target.member.id || link.eventRemoved) {
      const previous = link.eventId && !link.eventRemoved ? { userId: link.userId, eventId: link.eventId, generation: link.generation ?? 0 } : undefined;
      const generation = link.eventId ? (link.generation ?? 0) + 1 : 0;
      await persist({ userId: target.member.id, eventId: await digest(`farol:${target.member.id}:${board.id}:${item.id}:${generation}`), generation,
        previous, eventRemoved: false, fingerprint: "", intendedDepartment: target.intendedDepartment,
        actualDepartment: previous ? link.actualDepartment : undefined, fallbackReason: target.fallbackReason });
      if (previous) { await remove(previous); await persist({ previous: undefined, actualDepartment: undefined }); }
    }
    await guard();
    const body = JSON.stringify(calendarPayload(item, db.env.APP_ORIGIN));
    const updated = await googleCall(db, link.userId, eventPath(link.eventId), { method: "PUT", body }, [404], target.accessToken);
    if (updated.status === 404) {
      await guard();
      const created = await googleCall(db, link.userId, "calendar/v3/calendars/primary/events", { method: "POST", body: JSON.stringify({ ...calendarPayload(item, db.env.APP_ORIGIN), id: link.eventId }) }, [409], target.accessToken);
      if (created.status === 409) { await guard(); await googleCall(db, link.userId, eventPath(link.eventId), { method: "PUT", body }, [], target.accessToken); }
    }
    const syncedAt = now();
    // Update the shared connection before declaring the item fully synchronized.
    await db.patch(`integrations/${link.userId}-google`, { lastCalendarSync: syncedAt, calendarError: "", calendarNextAttemptAt: null });
    await persist({ intendedDepartment: target.intendedDepartment, actualDepartment: target.actualDepartment, fallbackReason: target.fallbackReason,
      fingerprint: await calendarFingerprint(item), syncState: "synced", syncedAt, error: "", attempts: 0,
      nextAttemptAt: target.fallbackReason ? new Date(Date.now() + 15 * 60000).toISOString() : null, leaseId: "", leaseUntil: "" });
    return link;
  } catch (error) {
    const current = await db.versioned<Item>(path);
    if (current?.data.googleCalendar?.leaseId === leaseId) {
      const attempts = (link.attempts ?? 0) + 1;
      const transient = !(error instanceof HttpError) || [429, 502, 503].includes(error.status);
      link = { ...link, syncState: "error", leaseId: "", leaseUntil: "", attempts,
        error: error instanceof HttpError ? error.message : "A Agenda não respondeu. A tentativa será retomada com o mesmo vínculo, sem criar cópia.",
        lastAttemptFingerprint: await calendarFingerprint(item), nextAttemptAt: transient && attempts < 5 ? retryAt(attempts - 1) : null };
      await db.patch(path, { googleCalendar: link }, current.updateTime);
      snapshot.googleCalendar = link;
      if (link.userId) {
        try { await db.patch(`integrations/${link.userId}-google`, { calendarError: link.error, calendarNextAttemptAt: link.nextAttemptAt }); }
        catch { /* The item remains the authoritative error and retry record. */ }
      }
    }
    throw error;
  }
}

export function automaticCalendarIntent(item: Item): CalendarLink | undefined {
  if (!item.due && !item.meetingDate && !item.eventStartAt) return item.googleCalendar;
  return { ...(item.googleCalendar ?? { userId: "", eventId: "", generation: 0 }), enabled: true, automatic: true,
    fingerprint: "", syncState: "pending", error: "", attempts: 0, nextAttemptAt: null };
}
export async function scanGoogleCalendar(db: DB, board: Board, item: Item) {
  const link = item.googleCalendar;
  if (!link) return;
  if (link.leaseId && Date.parse(link.leaseUntil ?? "") > Date.now()) return;
  const fingerprint = await calendarFingerprint(item);
  if (link.error && !link.nextAttemptAt && (!link.lastAttemptFingerprint || link.lastAttemptFingerprint === fingerprint)) return;
  if (link.nextAttemptAt && Date.parse(link.nextAttemptAt) > Date.now() && link.lastAttemptFingerprint === fingerprint) return;
  if (!link.error && link.syncState !== "syncing" && link.fingerprint === fingerprint && (!link.fallbackReason || !link.nextAttemptAt || Date.parse(link.nextAttemptAt) > Date.now())) return;
  try { return await syncCalendar(db, board, item); }
  catch { return item.googleCalendar; /* Persisted error; saved work remains valid. */ }
}
