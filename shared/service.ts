import { type Board, type Item } from "./model";
// Brazilian business hours use America/Sao_Paulo (UTC-03, no DST since 2019).
export function businessMinutes(
  start: string,
  end: string,
  hours: NonNullable<Board["businessHours"]> = {
    start: 9,
    end: 18,
    days: [1, 2, 3, 4, 5],
  },
) {
  const from = Date.parse(start),
    to = Date.parse(end);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return 0;
  const offset = 3 * 3600000;
  let day = Math.floor((from - offset) / 86400000) * 86400000 + offset;
  let total = 0;
  for (let n = 0; day < to && n < 36600; n++, day += 86400000) {
    if (!hours.days.includes(new Date(day).getUTCDay())) continue;
    const opening = day + hours.start * 3600000,
      closing = day + hours.end * 3600000;
    total +=
      Math.max(0, Math.min(to, closing) - Math.max(from, opening)) / 60000;
  }
  return total;
}
export function slaBreached(
  item: Item,
  board: Board,
  at = new Date().toISOString(),
) {
  return (
    !item.deleted &&
    !item.archived &&
    item.status !== "Concluído" &&
    !!item.slaHours &&
    businessMinutes(item.createdAt, at, board.businessHours) >=
      item.slaHours * 60
  );
}
