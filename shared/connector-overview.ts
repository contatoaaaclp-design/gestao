import { localDate, statuses } from "./model";

// Only counters and time buckets: never copy names, notes, owners or attachments.
export type OverviewSummary = {
  ready: boolean; dirty: boolean; phase: "items" | "proposals" | "done"; cursor: string;
  total: number; statuses: Record<string, number>; due: Record<string, number>;
  updated: Record<string, number>; pending: Record<string, number>; withoutDue: number;
  updatedAt: string;
};
export function emptyOverview(): OverviewSummary {
  return { ready: false, dirty: false, phase: "items", cursor: "", total: 0,
    statuses: {}, due: {}, updated: {}, pending: {}, withoutDue: 0, updatedAt: "" };
}
function add(map: Record<string, number>, key: string, delta: number) {
  // defineProperty also handles legacy labels such as __proto__ safely.
  const next = (Object.hasOwn(map, key) ? map[key] : 0) + delta;
  if (next) Object.defineProperty(map, key, { value: next, enumerable: true, writable: true, configurable: true });
  else delete map[key];
}
export function overviewContribution(summary: OverviewSummary, kind: "items" | "proposals", row: any, delta: number) {
  if (!row) return;
  if (kind === "proposals") {
    if (row.state === "pending") add(summary.pending, row.createdAt || "", delta);
    return;
  }
  if (row.deleted || row.archived) return;
  summary.total += delta;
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
  return { total: summary.total, byStatus: { ...Object.fromEntries(statuses.map(status => [status, 0])), ...summary.statuses },
    overdue: sum(summary.due, date => date < today),
    dueIn7Days: sum(summary.due, date => date >= today && date <= last),
    withoutDue: summary.withoutDue,
    stale: sum(summary.updated, date => Date.parse(date) < stale),
    pendingProposals: sum(summary.pending, date => Date.parse(date) > stale),
  };
}
