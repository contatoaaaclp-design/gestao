import { CalendarDays, Plus } from "lucide-react";
import {
  type Board,
  type Item,
  type Status,
  overdue,
  statuses,
} from "../../shared/model";
import { useData } from "../data";
import { Avatar, act, dateLabel } from "../ui";
import { statusClass } from "./status";
type Props = {
  categoryColumn?: import("../../shared/model").Column;
  board: Board;
  items: Item[];
  open: (id: string) => void;
  addItem: (name: string) => Promise<Item>;
  update: (item: Item, patch: Partial<Item>) => Promise<void>;
};
export function Kanban({ board, items, open, addItem, update, categoryColumn }: Props) {
  const { state } = useData();
  const lanes = categoryColumn ? [...(categoryColumn.options ?? []).map(o => o.name), ""] : board.module === "crm" ? board.groups : [...statuses];
  const laneOf = (i: Item) => categoryColumn ? String(i.values[categoryColumn.id] || "") : board.module === "crm" ? i.group : i.status;
  const lanePatch = (i: Item, s: string): Partial<Item> => categoryColumn ? { values: { ...i.values, [categoryColumn.id]: s } } : board.module === "crm" ? { group: s } : { status: s as Status };
  return (
    <div className="kanban">
      {lanes.map((s) => (
        <section
          key={s}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            const i = items.find(
              (i) => i.id === e.dataTransfer.getData("text/plain"),
            );
            if (i)
              act(() =>
                update(
                  i,
                  lanePatch(i, s),
                ),
              );
          }}
        >
          <header>
            <span className={"status-dot " + statusClass(s)} />
            <strong>{s || "Sem sele\u00e7\u00e3o"}</strong>
            <span>
              {
                items.filter(
                  (i) => laneOf(i) === s,
                ).length
              }
            </span>
          </header>
          {items
            .filter((i) => laneOf(i) === s)
            .map((i) => (
              <button
                className="kanban-card"
                key={i.id}
                draggable
                onDragStart={(e) => e.dataTransfer.setData("text/plain", i.id)}
                onClick={() => open(i.id)}
              >
                <span className={"priority-label priority-" + i.priority}>
                  {i.priority}
                </span>
                <h3>{i.name}</h3>
                <p>{i.group}</p>
                <div>
                  <span className={overdue(i) ? "late" : ""}>
                    <CalendarDays size={13} />
                    {dateLabel(i.due)}
                  </span>
                  {i.owner && (
                    <Avatar
                      name={
                        state.members.find((m) => m.id === i.owner)?.name ?? "?"
                      }
                      size={24}
                    />
                  )}
                </div>
              </button>
            ))}
          <button
            className="kanban-add"
            onClick={() =>
              act(async () => {
                const i = await addItem("Novo item");
                await update(
                  i,
                  lanePatch(i, s),
                );
                open(i.id);
              })
            }
          >
            <Plus size={16} /> Adicionar item
          </button>
        </section>
      ))}
    </div>
  );
}
