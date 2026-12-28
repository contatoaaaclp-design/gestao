import { canEditItem, statuses, type Board, type Item } from "../shared/model";
import { useData } from "./data";
import { act, dateLabel } from "./ui";
export function ItemCards({ board, items, open, update }: { board: Board; items: Item[]; open: (id: string) => void; update: (item: Item, patch: Partial<Item>) => Promise<void> }) {
  const { member, state } = useData();
  return <div className="item-cards">{items.map(item => <article key={item.id}><button className="card-title" onClick={() => open(item.id)}>{item.name}</button><p>{item.responsiblePerson || state.members.find(person => person.id === item.owner)?.name || "Responsável a definir"} · {dateLabel(item.due)}</p>
    <label>Status<select aria-label={`Status de ${item.name}`} disabled={!canEditItem(board, item, member!)} value={item.status} onChange={e => act(() => update(item, { status: e.target.value as Item["status"] }))}>{statuses.map(s => <option key={s}>{s}</option>)}</select></label>
    <p>{item.priority} · {item.department || board.department || "Sem diretoria"}</p>{item.googleCalendar && <span className={"sync-chip " + (item.googleCalendar.error ? "error" : "")}>{item.googleCalendar.error ? "Agenda: atenção" : item.googleCalendar.syncState === "synced" ? "Agenda sincronizada" : "Agenda pendente"}</span>}
  </article>)}{!items.length && <p>Nenhum item com estes filtros.</p>}</div>;
}
