import { z } from "zod";
import { base64url } from "jose";
import { DB, HttpError, digest, now } from "./db";
import { boardAccess, interactive, itemWrite, type Actor } from "./auth";
import { departmentAccounts } from "../shared/marine";
import { type Board, type Item, type Member, canAccess } from "../shared/model";
import { providerToken, reconnect } from "./integrations";

const scope = (service: string) => `https://www.googleapis.com/auth/${service}`;
export function googleOwner(board: Board, member: Member) {
  const department = board.accessPolicy === "department" ? board.department : "Mesa";
  const account = departmentAccounts.find(a => a.department === department);
  if (!account || member.email.toLowerCase() !== account.email || member.department !== department || !member.active || !canAccess(board, member.id, member.role, member.teamIds))
    throw new HttpError(403, "Use a conta da diretoria dona do quadro; quadros gerais e da mesa usam a conta principal.");
}
export async function googleCall(db: DB, uid: string, path: string, init: RequestInit = {}, allowed: number[] = []) {
  const res = await fetch(`https://www.googleapis.com/${path}`, { ...init, headers: { Authorization: `Bearer ${await providerToken(db, uid, "google")}`, "Content-Type": "application/json", ...init.headers } });
  if (res.status === 401) return reconnect(db, uid);
  if (!res.ok && !allowed.includes(res.status)) throw new HttpError(res.status === 429 ? 429 : 502, "O Google não concluiu a operação. Confira permissões e tente novamente manualmente.");
  return res;
}
export function calendarPayload(item: Item) {
  const date = item.due || item.meetingDate || "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))) throw new HttpError(400, "Salve um prazo ou data de reunião válida no item antes de enviar à Agenda.");
  const end = new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10);
  return { summary: item.name, description: item.description.slice(0, 20000), status: "confirmed", start: { date }, end: { date: end } };
}
export async function calendarFingerprint(item: Item) {
  return digest(JSON.stringify([item.name, item.description, item.due, item.meetingDate ?? "", item.deleted, item.archived]));
}
async function connected(db: DB, uid: string, service: string) {
  const c = await db.get<any>(`integrations/${uid}-google`);
  if (!c || c.reconnectRequired || !c.scopes?.includes(scope(service))) throw new HttpError(401, "Reconexão necessária: conecte Google em Configurações → Integrações.");
}
// Called only after explicit linking, or by the existing scanner for a changed link.
export async function syncCalendar(db: DB, board: Board, item: Item, member: Member) {
  googleOwner(board, member);
  const link = item.googleCalendar;
  if (!link || link.userId !== member.id) throw new HttpError(403, "Vínculo da Agenda pertence a outra conta.");
  const expectedId = await digest(`farol:${member.id}:${board.id}:${item.id}:${link.generation ?? 0}`);
  if (link.eventId !== expectedId) throw new HttpError(403, "Vínculo restaurado ou inválido. Vincule este item novamente pela tela.");
  await connected(db, member.id, "calendar.events");
  const path = `calendar/v3/calendars/primary/events/${link.eventId}`;
  const removing = !link.enabled || item.deleted || item.archived || (!item.due && !item.meetingDate);
  if (removing) await googleCall(db, member.id, path, { method: "DELETE" }, [404, 410]);
  else {
    const body = JSON.stringify(calendarPayload(item));
    const updated = await googleCall(db, member.id, path, { method: "PUT", body }, [404]);
    if (updated.status === 404) {
      const created = await googleCall(db, member.id, "calendar/v3/calendars/primary/events", { method: "POST", body: JSON.stringify({ ...calendarPayload(item), id: link.eventId }) }, [409]);
      if (created.status === 409) await googleCall(db, member.id, path, { method: "PUT", body });
    }
  }
  const result = { ...link, enabled: !removing, fingerprint: await calendarFingerprint(item), error: "", syncedAt: now() };
  // Keep a later user intent intact if unlink/relink raced this provider request.
  const latest = await db.versioned<Item>(`boards/${board.id}/items/${item.id}`);
  if (!latest || latest.data.googleCalendar?.eventId !== link.eventId || latest.data.googleCalendar.enabled !== link.enabled) return result;
  await db.patch(`boards/${board.id}/items/${item.id}`, { googleCalendar: result }, latest.updateTime);
  await db.patch(`integrations/${member.id}-google`, { lastCalendarSync: result.syncedAt });
  return result;
}
export async function scanGoogleCalendar(db: DB, board: Board, item: Item) {
  const link = item.googleCalendar;
  if (!link || link.error || link.fingerprint === await calendarFingerprint(item)) return;
  try {
    const member = await db.get<Member>(`members/${link.userId}`);
    if (!member) throw new HttpError(403, "Conta responsável indisponível.");
    await syncCalendar(db, board, item, member);
  } catch {
    await calendarError(db, board.id, item.id, link);
  }
}
async function calendarError(db: DB, boardId: string, itemId: string, link: NonNullable<Item["googleCalendar"]>) {
  const path = `boards/${boardId}/items/${itemId}`;
  const latest = await db.versioned<Item>(path);
  if (!latest || latest.data.googleCalendar?.eventId !== link.eventId || latest.data.googleCalendar.enabled !== link.enabled) return;
  try { await db.patch(path, { googleCalendar: { ...latest.data.googleCalendar, error: "Sincronização interrompida. Confira a conexão e tente novamente na Agenda do item." } }, latest.updateTime); }
  catch (error) { if (!(error instanceof HttpError) || error.status !== 409) throw error; }
}

// Reserve a provider-generated ID before any external create. CAS prevents duplicate
// folders/uploads after concurrent requests, an interrupted response or redeploy.
async function driveId(db: DB, uid: string, key: string, hash: string) {
  const path = `googleOperations/${await digest(`${uid}:${key}`)}`;
  const prior = await db.get<any>(path);
  if (prior) { if (prior.hash !== hash) throw new HttpError(409, "Esta operação já corresponde a outro arquivo."); return prior.fileId as string; }
  const generated = await (await googleCall(db, uid, "drive/v3/files/generateIds?count=1&space=drive")).json() as any;
  const fileId = z.string().regex(/^[\w-]+$/).parse(generated.ids?.[0]);
  try { await db.commit([{ path, data: { userId: uid, fileId, hash, createdAt: now() }, create: true }]); }
  catch (error) { if (!(error instanceof HttpError) || error.status !== 409) throw error; return driveId(db, uid, key, hash); }
  return fileId;
}
async function driveFolder(db: DB, uid: string, key: string, name: string, parent?: string) {
  const fileId = await driveId(db, uid, `folder:${key}`, key);
  await googleCall(db, uid, "drive/v3/files", { method: "POST", body: JSON.stringify({ id: fileId, name, mimeType: "application/vnd.google-apps.folder", ...(parent ? { parents: [parent] } : {}) }) }, [409]);
  return fileId;
}
const uploadInput = z.object({ operationId: z.uuid(), name: z.string().min(1).max(240), content: z.string().max(14 * 1024 * 1024).regex(/^[A-Za-z0-9+/]*={0,2}$/), type: z.string().regex(/^[\w.+-]+\/[\w.+-]+$/).max(120) });
export async function driveUpload(db: DB, actor: Actor, board: Board, item: Item, raw: unknown, minutes = false) {
  interactive(actor); googleOwner(board, actor.member);
  const data = minutes ? z.object({ confirmed: z.literal(true), year: z.enum(["2026", "2027"]), operationId: z.uuid() }).parse(raw) : null;
  if (minutes && (actor.member.role !== "admin" || actor.member.department !== "Mesa" || !/atas/i.test(board.id + board.name))) throw new HttpError(403, "Apenas a mesa pode confirmar a exportação de uma ata.");
  const input = data ? { operationId: data.operationId, name: `${item.name.slice(0, 180)}.txt`, type: "text/plain", content: base64url.encode(new TextEncoder().encode(`${item.name}\n\n${item.description}`)).replaceAll("-", "+").replaceAll("_", "/") } : uploadInput.parse(raw);
  const bytes = Uint8Array.from(atob(input.content), c => c.charCodeAt(0));
  if (!bytes.length || bytes.length > 10 * 1024 * 1024) throw new HttpError(400, "O arquivo deve ter entre 1 byte e 10 MB.");
  await connected(db, actor.uid, "drive.file");
  const hash = await digest(JSON.stringify([board.id, item.id, input.name, input.type, input.content, data?.year ?? ""]));
  const fileId = await driveId(db, actor.uid, `upload:${input.operationId}`, hash);
  const root = await driveFolder(db, actor.uid, "root", "Farol");
  const parent = data ? await driveFolder(db, actor.uid, `management:${data.year}`, `Gestão ${data.year}`, root) : root;
  const boundary = `farol_${fileId}`;
  const head = new TextEncoder().encode(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ id: fileId, name: input.name, parents: [parent] })}\r\n--${boundary}\r\nContent-Type: ${input.type}\r\n\r\n`);
  const tail = new TextEncoder().encode(`\r\n--${boundary}--`);
  const body = new Uint8Array(head.length + bytes.length + tail.length); body.set(head); body.set(bytes, head.length); body.set(tail, head.length + bytes.length);
  await googleCall(db, actor.uid, "upload/drive/v3/files?uploadType=multipart", { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body }, [409]);
  const file = { fileId, url: `https://drive.google.com/file/d/${fileId}/view`, name: input.name };
  // Re-read only on this explicit action; preserve concurrent links via a precondition.
  const latest = await db.versioned<Item>(`boards/${board.id}/items/${item.id}`);
  if (!latest || latest.data.deleted) throw new HttpError(409, "O item foi removido. O arquivo já está no Drive da conta responsável.");
  const googleDrive = [...(latest.data.googleDrive ?? []).filter(f => f.fileId !== fileId), file];
  await db.commit([{ path: `boards/${board.id}/items/${item.id}`, data: { ...latest.data, googleDrive }, updateTime: latest.updateTime }]);
  await db.patch(`integrations/${actor.uid}-google`, { lastDriveSync: now() });
  return file;
}
export async function googleRoute(request: Request, db: DB, actor: Actor, path: string) {
  const match = path.match(/^\/boards\/([\w-]+)\/items\/([\w-]+)\/google\/(calendar|drive|minutes)$/);
  if (!match) return null;
  interactive(actor);
  if (!["POST", "DELETE"].includes(request.method) || (request.method === "DELETE" && match[3] !== "calendar")) throw new HttpError(405, "Método não permitido.");
  const board = await boardAccess(db, actor, match[1]);
  googleOwner(board, actor.member);
  const version = await db.versioned<Item>(`boards/${board.id}/items/${match[2]}`);
  const item = version?.data;
  if (!item || item.deleted || item.archived) throw new HttpError(404, "Item indisponível.");
  itemWrite(actor, board, item);
  if (match[3] !== "calendar") return Response.json(await driveUpload(db, actor, board, item, await request.json(), match[3] === "minutes"));
  const enabled = request.method === "POST";
  if (enabled) calendarPayload(item);
  let generation = item.googleCalendar?.generation ?? 0;
  if (enabled && item.googleCalendar && !item.googleCalendar.enabled) {
    const previousId = await digest(`farol:${actor.uid}:${board.id}:${item.id}:${generation}`);
    if (item.googleCalendar.eventId === previousId) {
      await connected(db, actor.uid, "calendar.events");
      await googleCall(db, actor.uid, `calendar/v3/calendars/primary/events/${previousId}`, { method: "DELETE" }, [404, 410]);
    }
    generation++;
  }
  const eventId = await digest(`farol:${actor.uid}:${board.id}:${item.id}:${generation}`);
  const link = { ...item.googleCalendar, userId: actor.uid, eventId, generation, enabled, fingerprint: "", error: "" };
  // Persist intent first, so scanner can finish after a network interruption.
  await db.patch(`boards/${board.id}/items/${item.id}`, { googleCalendar: link }, version!.updateTime);
  try { return Response.json(await syncCalendar(db, board, { ...item, googleCalendar: link }, actor.member)); }
  catch (error) {
    await calendarError(db, board.id, item.id, link);
    throw error;
  }
}
