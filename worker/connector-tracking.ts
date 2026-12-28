import { z } from "zod";
import { connectorLinks, proposalResult } from "../shared/connector-links";
import { duplicateKey, overviewDimensionKey, overviewNumbers, type OverviewSummary } from "../shared/connector-overview";
import { museInputForBoard } from "../shared/muse";
import { canAccess, canReviewProposal, isDepartmentTransfer, type Board, type Item, type Member, type Proposal } from "../shared/model";
import { boardAccess, itemWrite, type Actor } from "./auth";
import { DB, HttpError, now, digest } from "./db";
import { proposalExpired } from "./proposal-notifications";
import { proposalSignals } from "./inbox-signals";
import { calendarFingerprint } from "./google";
import { calendarSyncStatus } from "../shared/calendar";

export const proposalVisible = (actor: Actor, board: Board, p: Proposal) => actor.member.role === "admin" ||
  p.userId === actor.uid || (p.department || p.payload.department || board.department) === actor.member.department;
export function presentProposal(p: Proposal, db: DB) {
  // Do not expose token hashes, proposer UID, reviewer UID or credential secrets.
  const { tokenId, userId, reviewedBy, requestFingerprint, ...safe } = p;
  return { ...safe, ...proposalResult(p, db.env.APP_ORIGIN) };
}
export function proposalFingerprint(input: object) {
  const stable = (value: any): any => Array.isArray(value) ? value.map(stable) : value && typeof value === "object"
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;
  return digest(JSON.stringify(stable(input)));
}
export async function boardPeople(db: DB, actor: Actor, board: Board) {
  return (await db.list<Member>("members", 100)).filter(m => m.active && canAccess(board, m.id, m.role, m.teamIds) &&
    (actor.member.role === "admin" || m.department === actor.member.department))
    .map(m => ({ id: m.id, name: m.name }));
}
export async function presentItems(db: DB, actor: Actor, board: Board, items: Item[]) {
  const people = items.some(i => i.owner) ? await boardPeople(db, actor, board) : [];
  return Promise.all(items.filter(i => !i.managedRecord).map(async item => ({ ...item, dueToDefine: !item.due,
    ownerName: people.find(p => p.id === item.owner)?.name ?? item.responsiblePerson ?? null,
    ...connectorLinks(db.env.APP_ORIGIN, board.id, item.id, item.group),
    calendarSync: calendarSyncStatus(item, item.googleCalendar?.fingerprint === await calendarFingerprint(item)),
  })));
}
export async function validateProposalPayload(db: DB, actor: Actor, board: Board, payload: Record<string, unknown>, allowDepartmentTransfer = false) {
  if (payload.group !== undefined && !board.groups.includes(String(payload.group))) throw new HttpError(400, "Grupo inválido. Consulte os grupos deste quadro.");
  if (!allowDepartmentTransfer && actor.member.role !== "admin" && payload.department !== undefined && payload.department !== actor.member.department) throw new HttpError(403, "A proposta deve permanecer na sua diretoria. Para passar uma demanda a outra diretoria, proponha a transferência mudando só o campo department; a diretoria de destino confirma na caixa dela.");
  if (payload.responsiblePerson && !payload.owner) {
    const people = await boardPeople(db, actor, board);
    const matches = people.filter(p => p.name === payload.responsiblePerson);
    if (matches.length !== 1) throw new HttpError(400, "Selecione o responsável por ID na lista de pessoas da diretoria.");
    payload.owner = matches[0].id;
  }
  if (payload.owner) {
    const people = await boardPeople(db, actor, board);
    if (!people.some(p => p.id === payload.owner)) throw new HttpError(400, "Selecione um responsável ativo da diretoria com acesso ao quadro.");
  }
}
export async function duplicateWarning(db: DB, board: Board, payload: Record<string, unknown>) {
  const summary = await db.get<OverviewSummary>(`connectorOverviews/${board.id}`);
  const available = !!summary?.ready && summary.version === 2;
  const count = available ? summary.duplicateKeys?.[duplicateKey(payload)] ?? 0 : 0;
  return { checked: available, count, basis: "normalized_title_owner_due", ...connectorLinks(db.env.APP_ORIGIN, board.id),
    message: !available ? "Resumo ainda não preparado. Confira demandas abertas no quadro antes de confirmar."
      : count ? "Há demanda aberta com título, responsável e prazo semelhantes. Confira o quadro antes de confirmar." : null };
}
export async function editProposal(request: Request, db: DB, actor: Actor, proposalId: string, raw: unknown) {
  if (actor.connector && !actor.scopes.includes("propose")) throw new HttpError(403, "A credencial não permite propostas.");
  const version = await db.versioned<Proposal>(`proposals/${proposalId}`);
  if (!version) throw new HttpError(404, "Proposta não encontrada.");
  const p = version.data, board = await boardAccess(db, actor, p.boardId);
  if (actor.connector ? !proposalVisible(actor, board, p) : !canReviewProposal(board, actor.member, p.userId, p.department ?? String(p.payload.department ?? ""))) throw new HttpError(404, "Proposta não encontrada.");
  if (p.state !== "pending" || proposalExpired(p)) throw new HttpError(409, "Só propostas pendentes e dentro da validade podem ser editadas. Crie outra proposta.");
  const expected = request.headers.get("If-Match");
  if (!expected) throw new HttpError(428, "Envie If-Match com updatedAt da proposta para evitar sobrescrever outra edição.");
  if (expected !== (p.updatedAt ?? p.createdAt)) throw new HttpError(409, "A proposta mudou. Consulte-a novamente antes de editar.");
  const { payload: patch } = z.object({ payload: z.record(z.string(), z.unknown()) }).strict().parse(raw);
  if (!["create", "update"].includes(p.action)) throw new HttpError(400, "Edição disponível para propostas de criação ou atualização de item.");
  const payload = museInputForBoard(board, p.action === "update").parse({ ...p.payload, ...patch });
  const original = p.action === "update" ? await db.get<Item>(`boards/${board.id}/items/${p.itemId}`) : null;
  const transfer = !!original && isDepartmentTransfer(p.action, payload, original.department) && original.department === actor.member.department;
  await validateProposalPayload(db, actor, board, payload, transfer);
  itemWrite(actor, board, original ?? { owner: String(payload.owner ?? ""), department: String(payload.department ?? p.department ?? board.department ?? "") });
  if (p.action === "update" && (!original || original.deleted || original.archived)) throw new HttpError(404, "Item indisponível.");
  const updated = { ...p, payload, department: String(payload.department ?? p.department ?? board.department ?? ""), after: { ...payload, ...(payload.values ? { values: { ...(original?.values ?? {}), ...payload.values } } : {}) },
    before: Object.fromEntries(Object.keys(payload).map(key => [key, (original as any)?.[key] ?? null])),
    updatedAt: new Date(Math.max(Date.now(), Date.parse(p.updatedAt ?? p.createdAt) + 1)).toISOString() };
  await db.commit([{ path: `proposals/${p.id}`, data: updated, updateTime: version.updateTime }, ...await proposalSignals(db, board, p.userId, updated.department)]);
  return presentProposal(updated, db);
}
export async function connectorTracking(request: Request, db: DB, actor: Actor, path: string) {
  const url = new URL(request.url), method = request.method;
  if (method !== "GET") return null;
  if (path === "/connector/health") {
    const connection = await db.get<any>(`integrations/${actor.uid}-google`);
    const service = (scope: string, lastSync: string | undefined) => ({
      connected: !!connection && !connection.reconnectRequired && !!connection.scopes?.includes(`https://www.googleapis.com/auth/${scope}`),
      lastSync: lastSync ?? null, nextAttemptAt: scope === "calendar.events" ? connection?.calendarNextAttemptAt ?? null : null,
      error: connection?.reconnectRequired ? "Reconexão necessária." : scope === "calendar.events" ? connection?.calendarError || null : null,
      action: connection?.reconnectRequired || !connection ? "Conecte a conta da diretoria em Configurações → Integrações." : "O estado de envio e os erros de cada demanda estão no campo calendarSync do item.",
    });
    return Response.json({ service: "Farol", authenticated: true, release: db.env.RELEASE_COMMIT ?? null,
      calendar: service("calendar.events", connection?.lastCalendarSync), drive: service("drive.file", connection?.lastDriveSync),
      pollAfterSeconds: 60, retryPolicy: "Em erros, dobre o intervalo até 15 minutos e respeite Retry-After. Interrompa em 401/403." });
  }
  if (path === "/connector/proposals") {
    const boardId = z.string().regex(/^[\w-]{1,180}$/).parse(url.searchParams.get("boardId"));
    const board = await boardAccess(db, actor, boardId);
    const state = z.enum(["pending", "approved", "rejected", "expired", "all"]).parse(url.searchParams.get("state") ?? "pending");
    const cursor = z.string().regex(/^[\w-]{0,180}$/).parse(url.searchParams.get("cursor") ?? "");
    const rows = await db.scan<Proposal>("proposals", 51, cursor, [{ field: "boardId", value: board.id }]);
    const page = rows.slice(0, 50);
    return Response.json({ proposals: page.filter(p => proposalVisible(actor, board, p))
      .map(p => presentProposal(p, db)).filter(p => (state === "all" || p.state === state) &&
        (!url.searchParams.get("department") || (p.department || p.payload.department || board.department) === url.searchParams.get("department"))),
      next: rows.length > 50 ? page.at(-1)!.id : "", pollAfterSeconds: 60 });
  }
  const group = path.match(/^\/connector\/boards\/([\w-]+)\/(groups|people|events|summary)$/);
  if (!group) return null;
  const board = await boardAccess(db, actor, group[1]);
  if (group[2] === "groups") return Response.json({ boardId: board.id, groups: board.groups.map(name => ({ name, ...connectorLinks(db.env.APP_ORIGIN, board.id, "", name) })) });
  if (group[2] === "people") return Response.json({ boardId: board.id, people: await boardPeople(db, actor, board) });
  const summary = await db.get<OverviewSummary>(`connectorOverviews/${board.id}`);
  if (group[2] === "events") {
    const rawSince = url.searchParams.get("updated_since"), cursor = url.searchParams.get("cursor");
    if (rawSince && (!/^\d{4}-\d{2}-\d{2}T/.test(rawSince) || !Number.isFinite(Date.parse(rawSince)))) throw new HttpError(400, "updated_since deve ser uma data ISO válida.");
    const since = rawSince ? new Date(rawSince).toISOString() : null;
    if (cursor && !/^\d+$/.test(cursor)) throw new HttpError(400, "Cursor deve ser a sequência devolvida no feed.");
    const events = summary?.events ?? [], first = events[0]?.sequence ?? (summary?.sequence ?? 0) + 1;
    const resetRequired = !summary?.feedStartedAt || (cursor !== null ? Number(cursor) < first - 1 || Number(cursor) > (summary.sequence ?? 0)
      : !!since && (since < summary.feedStartedAt || (first > 1 && since <= (events[0]?.at ?? ""))));
    return Response.json({ boardId: board.id, events: events.filter(e => (cursor !== null ? e.sequence > Number(cursor) : !since || e.at >= since))
      .filter(e => actor.member.role === "admin" || !e.department || e.department === actor.member.department || board.department === actor.member.department)
      .map(e => ({ ...e, ...connectorLinks(db.env.APP_ORIGIN, board.id, e.itemId, "", e.proposalId) })),
      cursor: String(summary?.sequence ?? 0), resetRequired, pollAfterSeconds: 60,
      action: resetRequired ? "Recarregue os itens e propostas paginados e retome com o cursor deste feed." : null });
  }
  if (!summary?.ready || summary.version !== 2) return Response.json({ boardId: board.id, ready: false,
    reason: "A mesa precisa preparar ou atualizar o resumo deste quadro.", readyAt: null,
    action: { method: "POST", path: `/boards/${board.id}/connector-overview/prepare`, repeatUntil: "ready=true", requires: "mesa" } });
  const department = url.searchParams.get("department"), owner = url.searchParams.get("owner");
  if (department && owner) throw new HttpError(400, "Consulte um agrupamento por vez: diretoria ou responsável.");
  const select = (map: Record<string, OverviewSummary> | undefined, key: string) => map && Object.hasOwn(map, overviewDimensionKey(key)) ? map[overviewDimensionKey(key)] : null;
  const selected = department ? select(summary.byDepartment, department) : owner !== null ? select(summary.byOwner, owner) : summary;
  return Response.json({ boardId: board.id, ready: true, ...overviewNumbers(selected ?? { ...summary, total: 0, statuses: {}, due: {}, updated: {}, pending: {}, withoutDue: 0, withoutOwner: 0 }),
    byDepartment: Object.fromEntries(Object.entries(summary.byDepartment ?? {}).map(([id, value]) => [id.slice(2), overviewNumbers(value)])),
    byOwner: Object.fromEntries(Object.entries(summary.byOwner ?? {}).map(([id, value]) => [id.slice(2), overviewNumbers(value)])), updatedAt: summary.updatedAt });
}
