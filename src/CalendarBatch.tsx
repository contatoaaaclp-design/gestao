import { useState } from "react";
import type { Board, Item } from "../shared/model";
import { calendarDepartment } from "../shared/calendar";
import { useData } from "./data";
import { act, Modal, dateLabel } from "./ui";
export function CalendarBatch({ board, items, close }: { board: Board; items: Item[]; close: () => void }) {
  const { api, state, refresh } = useData(); const [busy, setBusy] = useState(false);
  const [selected] = useState(() => items.slice(0, 20));
  return <Modal title="Confirmar envio à Agenda" close={() => { if (!busy) close(); }}><div className="modal-body"><p>Serão enfileirados {selected.length} itens. O destino pode usar a Agenda da mesa se a diretoria não estiver conectada. Consulte Pendências da Agenda para acompanhar.</p>
    {items.length > 20 && <p>Este lote contém somente os primeiros 20 selecionados.</p>}
    {selected.map(item => <article key={item.id}><strong>{item.name}</strong><p>{item.eventStartAt ? new Date(item.eventStartAt).toLocaleString("pt-BR") : dateLabel(item.due || item.meetingDate || "")} · {calendarDepartment(board, item, state.members.find(m => m.id === item.owner)?.department)}</p></article>)}
    <button className="primary" disabled={busy || !selected.length} onClick={() => act(async () => { setBusy(true); try { await api(`/boards/${board.id}/google/calendar/batch`, { method: "POST", body: JSON.stringify({ itemIds: selected.map(i => i.id) }) }); refresh(); close(); } finally { setBusy(false); } }, "Envio à Agenda enfileirado.")}>Confirmar envio dos selecionados</button>
  </div></Modal>;
}
