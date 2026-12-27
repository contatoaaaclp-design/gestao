export function deadlineMilestone(due: string, today: string): "month" | "15" | "7" | "1" | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return null;
  const date = new Date(due + "T12:00:00Z");
  const day = date.getUTCDate(); date.setUTCDate(1); date.setUTCMonth(date.getUTCMonth() - 1);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, last));
  if (date.toISOString().slice(0, 10) === today) return "month";
  const distance = Math.round((Date.parse(due) - Date.parse(today)) / 86400000);
  return [15, 7, 1].includes(distance) ? String(distance) as "15" | "7" | "1" : null;
}
