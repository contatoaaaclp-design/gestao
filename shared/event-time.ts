import { z } from "zod";

export const eventTimeFields = {
  eventStartAt: z.union([z.literal(""), z.iso.datetime({ offset: true })]).optional(),
  eventEndAt: z.union([z.literal(""), z.iso.datetime({ offset: true })]).optional(),
  eventTimeZone: z.string().max(100).refine(value => { try { new Intl.DateTimeFormat("pt-BR", { timeZone: value }); return true; } catch { return false; } }, "Fuso horário inválido.").optional(),
};
export function validateEventTime(item: { eventStartAt?: string; eventEndAt?: string; eventTimeZone?: string }) {
  if (!item.eventStartAt && !item.eventEndAt) return;
  if (!item.eventStartAt || !item.eventEndAt || !item.eventTimeZone) throw Error("Informe início, fim e fuso do evento.");
  if (!Number.isFinite(Date.parse(item.eventStartAt)) || !Number.isFinite(Date.parse(item.eventEndAt)) || Date.parse(item.eventEndAt) <= Date.parse(item.eventStartAt)) throw Error("O fim do evento deve ser posterior ao início.");
  if (Date.parse(item.eventEndAt) - Date.parse(item.eventStartAt) > 31 * 86400000) throw Error("Use eventos de até 31 dias.");
}
