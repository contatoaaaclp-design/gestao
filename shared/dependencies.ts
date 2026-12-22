import { dependsOnCycle, type Item } from "./model";
export type DateChange = { id: string; name: string; beforeStart: string; beforeDue: string; start: string; due: string; updatedAt: string };
const shift = (date: string, days: number) => {
  if (!date) return "";
  const time = Date.parse(date) + days * 86400000;
  if (!Number.isFinite(time)) throw Error("Data inválida na cadeia.");
  const result = new Date(time).toISOString().slice(0,10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(result)) throw Error("Data fora do intervalo permitido.");
  return result;
};
// Each reachable successor moves once, even in a diamond. Missing dates stay empty.
export function reschedulePlan(items: Item[], predecessorId: string, due: string): DateChange[] {
  const predecessor = items.find(i => i.id === predecessorId);
  if (!predecessor || !predecessor.due || !due || predecessor.due === due) return [];
  const delta = Math.round((Date.parse(due) - Date.parse(predecessor.due)) / 86400000);
  if (!Number.isFinite(delta)) throw Error("Prazo inválido.");
  const reached = new Set([predecessorId]);
  for (let changed = true; changed;) {
    changed = false;
    for (const item of items.filter(i => !i.deleted && !i.archived)) {
      if (!reached.has(item.id) && item.dependencies.some(id => reached.has(id))) { reached.add(item.id); changed = true; }
    }
  }
  for (const item of items.filter(i => reached.has(i.id)))
    if (dependsOnCycle(items, item.id, item.dependencies)) throw Error("Dependência circular. Corrija a cadeia antes de reprogramar.");
  return items.filter(i => i.id !== predecessorId && reached.has(i.id) && (i.start || i.due)).map(i => ({ id: i.id, name: i.name, beforeStart: i.start, beforeDue: i.due, start: shift(i.start, delta), due: shift(i.due, delta), updatedAt: i.updatedAt }));
}
