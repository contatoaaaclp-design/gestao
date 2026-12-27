import { canAccess, type Board } from "../shared/model";
import { emptyOverview, overviewContribution, overviewNumbers, type OverviewSummary } from "../shared/connector-overview";
import { admin, boardAccess, type Actor } from "./auth";
import { DB, HttpError, now } from "./db";

export type SummaryWrite = { path: string; data?: any; remove?: boolean; create?: boolean; updateTime?: string };
const summaryPath = (boardId: string) => `connectorOverviews/${boardId}`;
const tracked = (path: string) => path.match(/^boards\/([\w-]+)(?:\/(items)\/[\w-]+)?$/) || path.match(/^(proposals)\/[\w-]+$/);

// Called by the database boundary for every server write, including forms,
// automations, restore, expiration and human approvals. CAS makes the delta and
// original document one atomic operation, even for otherwise blind PATCHes.
export async function overviewWrites(db: DB, writes: SummaryWrite[]) {
  const relevant = writes.filter(w => tracked(w.path));
  if (!relevant.length) return [];
  const prior = await db.versionedMany<any>(relevant.map(w => w.path));
  const boards = new Set<string>();
  for (const w of relevant) {
    const match = w.path.match(/^boards\/([^/]+)/);
    if (match) boards.add(match[1]);
    else {
      if (prior.get(w.path)?.data.boardId) boards.add(prior.get(w.path)!.data.boardId);
      if (w.data?.boardId) boards.add(w.data.boardId);
    }
    const previous = prior.get(w.path);
    // Preserve the caller's stricter precondition; add one for blind mutations.
    if (!w.create && !w.updateTime) {
      if (previous) w.updateTime = previous.updateTime;
      else if (!w.remove) w.create = true;
    }
  }
  // Every item writer also claims the board version. Structural changes such
  // as renaming a group cannot race a form, restore or automation insertion.
  const guardPaths = [...boards].filter(boardId => relevant.some(w => w.path.startsWith(`boards/${boardId}/items/`)) && !writes.some(w => w.path === `boards/${boardId}`)).map(boardId => `boards/${boardId}`);
  const guards = await db.versionedMany<any>(guardPaths);
  for (const [path, version] of guards) writes.push({ path, data: version.data, updateTime: version.updateTime });
  const summaries = await db.versionedMany<OverviewSummary>([...boards].map(summaryPath));
  const result: SummaryWrite[] = [];
  for (const boardId of boards) {
    const path = summaryPath(boardId), version = summaries.get(path);
    const summary = structuredClone(version?.data ?? emptyOverview());
    if (summary.version !== 2) { summary.ready = false; summary.dirty = true; }
    summary.feedStartedAt ??= now();
    const newBoard = relevant.some(w => w.path === `boards/${boardId}` && !prior.has(w.path) && !w.remove);
    if (!version && newBoard) { summary.ready = true; summary.phase = "done"; }
    if (!summary.ready) summary.dirty = true;
    for (const w of relevant) {
      const match = w.path.match(/^boards\/([^/]+)\/items\//);
      const kind = match ? "items" : w.path.startsWith("proposals/") ? "proposals" : null;
      if (!kind) continue;
      const before = prior.get(w.path)?.data;
      if ((match?.[1] ?? w.data?.boardId ?? before?.boardId) === boardId) {
        const after = w.remove ? null : w.data;
        if (kind === "items" || kind === "proposals") {
          const type = kind === "items" ? "item.changed" : `proposal.${!before ? "created" : after?.state !== before.state ? after?.state ?? "removed" : "updated"}`;
          const sequence = (summary.sequence ?? 0) + 1;
          summary.sequence = sequence;
          summary.events = [...(summary.events ?? []), { sequence, type, at: now(),
            ...(kind === "items" ? { itemId: w.path.split("/").at(-1)! } : { proposalId: w.path.split("/").at(-1)!, itemId: after?.itemId ?? before?.itemId ?? "", state: after?.state ?? "removed" }),
            department: after?.department ?? before?.department ?? "" }].slice(-100);
        }
      }
      if ((match?.[1] ?? before?.boardId) === boardId && summary.ready) overviewContribution(summary, kind, before, -1);
      if (!w.remove && (match?.[1] ?? w.data?.boardId) === boardId && summary.ready) overviewContribution(summary, kind, w.data, 1);
    }
    summary.updatedAt = now();
    // Preserve business writes if unusual legacy buckets exceed the safe size.
    // Never expose a truncated summary as complete.
    if (new TextEncoder().encode(JSON.stringify(summary)).byteLength > 100000) Object.assign(summary, emptyOverview(), { dirty: true, updatedAt: now() });
    result.push({ path, data: summary, ...(version ? { updateTime: version.updateTime } : { create: true }) });
  }
  return result;
}

export async function connectorOverview(db: DB, actor: Actor, pageToken = "") {
  let boards: Board[], nextPageToken = "";
  if (actor.boardScope === "all") {
    const page = await db.page<Board>("boards", 100, pageToken);
    boards = page.items.filter(b => canAccess(b, actor.uid, actor.member.role, actor.member.teamIds));
    nextPageToken = page.nextPageToken;
  } else {
    const allowed = actor.boardIds.length ? await db.getMany<Board>(actor.boardIds.map(id => `boards/${id}`)) : new Map<string, Board>();
    boards = [...allowed.values()].filter(b => canAccess(b, actor.uid, actor.member.role, actor.member.teamIds));
  }
  boards = boards.filter(b => !b.archived);
  const summaries = boards.length ? await db.getMany<OverviewSummary>(boards.map(b => summaryPath(b.id))) : new Map<string, OverviewSummary>();
  const time = new Date();
  return Response.json({ asOf: time.toISOString(), nextPageToken, boards: boards.map(board => {
    const summary = summaries.get(summaryPath(board.id));
    return { boardId: board.id, name: board.name,
      ...(summary?.ready && summary.version === 2 ? { ready: true, ...overviewNumbers(summary, time), updatedAt: [summary.updatedAt, board.updatedAt].sort().at(-1) }
        : { ready: false, reason: "A mesa precisa preparar o resumo deste quadro no Farol.", readyAt: null,
          action: { method: "POST", path: `/boards/${board.id}/connector-overview/prepare`, repeatUntil: "ready=true", requires: "mesa" } }) };
  }) }, { headers: { "Cache-Control": "no-store" } });
}

// Explicit, resumable backfill. One bounded page per human-triggered request.
// Any concurrent business mutation invalidates the build; never publish mixed
// snapshots. No rebuild is performed by GET, cron, listener or connector token.
export async function rebuildOverview(request: Request, db: DB, actor: Actor, path: string) {
  const match = path.match(/^\/boards\/([\w-]+)\/connector-overview\/prepare$/);
  if (!match) return null;
  admin(actor);
  if (request.method !== "POST") throw new HttpError(405, "Use POST.");
  const board = await boardAccess(db, actor, match[1]), target = summaryPath(board.id);
  const version = await db.versioned<OverviewSummary>(target);
  if (version?.data.ready && version.data.version === 2) return Response.json({ ready: true });
  const summary = structuredClone(!version || version.data.dirty || version.data.version !== 2 ? { ...emptyOverview(),
    events: version?.data.events ?? [], sequence: version?.data.sequence ?? 0, feedStartedAt: version?.data.feedStartedAt ?? now() } : version.data);
  const collection = summary.phase === "items" ? `boards/${board.id}/items` : "proposals";
  const rows = await db.scan<any>(collection, 50, summary.cursor, summary.phase === "proposals" ? [{field:"boardId",value:board.id}] : []);
  for (const row of rows) {
    if (summary.phase === "items" || row.boardId === board.id) overviewContribution(summary, summary.phase === "items" ? "items" : "proposals", row, 1);
    summary.updatedAt = [summary.updatedAt, row.updatedAt ?? row.createdAt ?? ""].sort().at(-1)!;
  }
  summary.cursor = rows.at(-1)?.id ?? summary.cursor;
  if (rows.length < 50) {
    if (summary.phase === "items") { summary.phase = "proposals"; summary.cursor = ""; }
    else { summary.ready = true; summary.phase = "done"; }
  }
  if (new TextEncoder().encode(JSON.stringify(summary)).byteLength > 100000) throw new HttpError(422, "Resumo excede o limite de tamanho; contagens não publicadas.");
  await db.commit([{ path: target, data: summary, ...(version ? { updateTime: version.updateTime } : { create: true }) }]);
  return Response.json({ ready: summary.ready, phase: summary.phase, processed: rows.length });
}
