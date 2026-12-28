import type { Item } from "../shared/model";

function localInput(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export function EventTimeFields({ item, patch }: { item: Item; patch: (value: Partial<Item>) => void }) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const change = (field: "eventStartAt" | "eventEndAt", value: string) => patch({ [field]: value ? new Date(value).toISOString() : "", eventTimeZone: zone });
  return <fieldset className="event-time-fields"><legend>Horário na Agenda (opcional)</legend>
    <p className="hint">Informe os dois horários para uma reunião. Fuso deste aparelho: {zone}. Sem horários, o prazo continua como dia inteiro.</p>
    <label>Início do evento<input type="datetime-local" value={localInput(item.eventStartAt)} onChange={e => change("eventStartAt", e.target.value)} /></label>
    <label>Fim do evento<input type="datetime-local" value={localInput(item.eventEndAt)} onChange={e => change("eventEndAt", e.target.value)} /></label>
    {(item.eventStartAt || item.eventEndAt) && <button type="button" className="secondary small" onClick={() => patch({ eventStartAt: "", eventEndAt: "", eventTimeZone: zone })}>Usar dia inteiro</button>}
  </fieldset>;
}
