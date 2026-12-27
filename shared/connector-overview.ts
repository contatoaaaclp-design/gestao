import { localDate, statuses } from "./model";

// Counters, person IDs and bounded event references; never copy names, notes,
// personal contact data or attachments into this materialized document.
export type OverviewSummary = {
  version?: number;
  withoutOwner?: number;
  byDepartment?: Record<string, OverviewSummary>;
  byOwner?: Record<string, OverviewSummary>;
  duplicateKeys?: Record<string, number>;
  events?: { sequence: number; type: string; at: string; proposalId?: string; itemId?: string; state?: string; department?: string }[];
  sequence?: number;
  feedStartedAt?: string;
  ready: boolean; dirty: boolean; phase: "items" | "proposals" | "done"; cursor: string;
  total: number; statuses: Record<string, number>; due: Record<string, number>;
  updated: Record<string, number>; pending: Record<string, number>; withoutDue: number;
  updatedAt: string;
};
export function emptyOverview(): OverviewSummary {
  return { version: 2, withoutOwner: 0, byDepartment: {}, byOwner: {}, duplicateKeys: {}, ready: false, dirty: false, phase: "items", cursor: "", total: 0,
    statuses: {}, due: {}, updated: {}, pending: {}, withoutDue: 0, updatedAt: "" };
}
function add(map: Record<string, number>, key: string, delta: number) {
  // defineProperty also handles legacy labels such as __proto__ safely.
  const next = (Object.hasOwn(map, key) ? map[key] : 0) + delta;
  if (next) Object.defineProperty(map, key, { value: next, enumerable: true, writable: true, configurable: true });
  else delete map[key];
}
// Firestore map fields cannot be empty or use reserved __...__ names. Keep
// unassigned dimensions reversible without colliding with a real person ID.
export const overviewDimensionKey = (value: string) => `v:${value}`;
export function duplicateKey(row: any) {
  const title = String(row.name ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  let hash = 2166136261;
  for (const c of JSON.stringify([title, row.owner || "", row.due || ""])) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(16);
}
export function overviewContribution(summary: OverviewSummary, kind: "items" | "proposals", row: any, delta: number, nested = false) {
  if (!row) return;
  if (!nested && summary.version === 2) {
    for (const [field, rawKey] of [["byDepartment", row.department || ""], ["byOwner", kind === "items" ? row.owner || "" : null]] as const) {
      if (rawKey === null) continue;
      const key = overviewDimensionKey(rawKey);
      const map = summary[field] ??= {};
      if (!Object.hasOwn(map, key)) Object.defineProperty(map, key, { value: emptyOverview(), enumerable: true, configurable: true, writable: true });
      overviewContribution(map[key], kind, row, delta, true);
    }
  }
  if (kind === "proposals") {
    if (row.state === "pending") add(summary.pending, row.createdAt || "", delta);
    return;
  }
  if (row.deleted || row.archived || row.managedRecord) return;
  summary.total += delta;
  if (!row.owner) summary.withoutOwner = (summary.withoutOwner ?? 0) + delta;
  if (row.status !== "Feito") add(summary.duplicateKeys ??= {}, duplicateKey(row), delta);
  add(summary.statuses, row.status || "Sem status", delta);
  if (!row.due) summary.withoutDue += delta;
  if (row.status !== "Feito") {
    if (row.due) add(summary.due, row.due, delta);
    if (row.updatedAt) add(summary.updated, row.updatedAt, delta);
  }
}
export function overviewNumbers(summary: OverviewSummary, time = new Date()) {
  const today = localDate(time), end = new Date(today + "T12:00:00Z");
  end.setUTCDate(end.getUTCDate() + 7);
  const last = end.toISOString().slice(0, 10), stale = time.getTime() - 7 * 86400000;
  const sum = (map: Record<string, number>, test: (key: string) => boolean) =>
    Object.entries(map).reduce((n, [key, count]) => n + (test(key) ? count : 0), 0);
  return { total: summary.total, open: summary.total - (summary.statuses.Feito ?? 0), withoutOwner: summary.withoutOwner ?? 0, byStatus: { ...Object.fromEntries(statuses.map(status => [status, 0])), ...summary.statuses },
    overdue: sum(summary.due, date => date < today),
    dueIn7Days: sum(summary.due, date => date >= today && date <= last),
    withoutDue: summary.withoutDue,
    stale: sum(summary.updated, date => Date.parse(date) < stale),
    pendingProposals: sum(summary.pending, date => Date.parse(date) > stale),
  };
}
