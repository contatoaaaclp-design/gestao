import { ColumnValue } from "../ColumnValue";
import { ColumnOptions } from "../ColumnOptions";
import { currencySum, columnText } from "../../shared/columns";
import { canEditBoard, type Column } from "../../shared/model";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  MessageSquare,
  MoreHorizontal,
  Plus,
} from "lucide-react";
import { useState, type Dispatch, type SetStateAction } from "react";
import { departments } from "../../shared/marine";
import {
  canEditItem,
  formula,
  overdue,
  percent,
  priorities,
  statuses,
  type Board,
  type Item,
  type Priority,
  type Status,
} from "../../shared/model";
import { useData } from "../data";
import { RelationCell } from "../RelationCell";
import { act, dateLabel } from "../ui";
import { statusClass } from "./status";
type Props = {
  board: Board;
  items: Item[];
  grouping: string[];
  groupOf: (item: Item) => string;
  collapsed: string[];
  setCollapsed: Dispatch<SetStateAction<string[]>>;
  selected: string[];
  setSelected: Dispatch<SetStateAction<string[]>>;
  groupedAdd: (name: string, group: string) => Promise<Item>;
  open: (id: string) => void;
  addColumn: () => void;
  addGroup: () => void;
  update: (item: Item, patch: Partial<Item>) => Promise<void>;
};
export function Table({
  board,
  items,
  grouping,
  groupOf,
  collapsed,
  setCollapsed,
  selected,
  setSelected,
  groupedAdd,
  open,
  addColumn,
  addGroup,
  update,
}: Props) {
  const [editingColumn, setEditingColumn] = useState<Column | null>(null);
  const { state, member } = useData();
  return (
    <div className="groups" onKeyDown={event => {
      if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
      const cell = (event.target as HTMLElement).closest("td");
      const row = cell?.parentElement as HTMLTableRowElement | null;
      if (!row || !cell) return;
      const target = (event.key === "ArrowDown" ? row.nextElementSibling : row.previousElementSibling) as HTMLTableRowElement | null;
      const control = target?.cells[(cell as HTMLTableCellElement).cellIndex]?.querySelector<HTMLElement>("button:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex='0']");
      if (control) { event.preventDefault(); control.focus(); }
    }}>
      <p className="hint keyboard-hint">Tab navega pelas células. Alt + ↑/↓ muda de linha na mesma coluna.</p>
      {editingColumn && <ColumnOptions board={board} column={editingColumn} close={() => setEditingColumn(null)} />}
      {board.columns.filter(c => c.type === "currency").map(c => <p key={c.id}>Total {c.name}: {columnText(c, currencySum(items, c.id))}</p>)}

      {grouping.map((group, n) => {
        const groupItems = items.filter(
          (i) => groupOf(i) === group && !i.parentId,
        );
        const color = ["#6b5cdb", "#1b7c72", "#8f6629", "#3a71b0"][n % 4];
        return (
          <section
            className="item-group"
              id={`group-${encodeURIComponent(group)}`}
            key={group}
            style={{ "--group-color": color } as React.CSSProperties}
          >
            <header className="group-heading">
              <button
                className="icon"
                aria-label={"Recolher " + group}
                onClick={() =>
                  setCollapsed(
                    collapsed.includes(group)
                      ? collapsed.filter((g) => g !== group)
                      : [...collapsed, group],
                  )
                }
              >
                {collapsed.includes(group) ? (
                  <ChevronRight size={19} />
                ) : (
                  <ChevronDown size={19} />
                )}
              </button>
              <h2>{group || "Sem sele\u00e7\u00e3o"}</h2>
              <span>{groupItems.length} itens</span>
              <div className="group-line" />
              <button
                className="icon"
                onClick={() =>
                  act(() =>
                    groupedAdd("Novo item", group).then((i) => open(i.id)),
                  )
                }
                aria-label={"Adicionar item em " + group}
              >
                <Plus size={18} />
              </button>
            </header>
            {!collapsed.includes(group) && (
              <>
                <div
                  className="table-scroll"
                  tabIndex={0}
                  role="region"
                  aria-label={"Itens de " + group}
                >
                  <table className="item-table">
                    <thead>
                      <tr>
                        <th className="check-cell">
                          <input
                            aria-label={"Selecionar grupo " + group}
                            type="checkbox"
                            checked={
                              groupItems.length > 0 &&
                              groupItems.every((i) => selected.includes(i.id))
                            }
                            onChange={(e) =>
                              setSelected(
                                e.target.checked
                                  ? [
                                      ...new Set([
                                        ...selected,
                                        ...groupItems.map((i) => i.id),
                                      ]),
                                    ]
                                  : selected.filter(
                                      (id) =>
                                        !groupItems.some((i) => i.id === id),
                                    ),
                              )
                            }
                          />
                        </th>
                        <th className="item-name-col">
                          {board.module === "service"
                            ? "Solicitação"
                            : board.module === "crm"
                              ? "Oportunidade"
                              : "Item"}
                        </th>
                        <th>Responsável</th>
                        <th>Status</th>
                        <th>Prazo</th>
                        <th>Prioridade</th>
                        {board.accessPolicy && <th>Diretoria</th>}
                        {board.columns.map((c) => (
                          <th key={c.id}>{c.name}{["select", "tags"].includes(c.type) && canEditBoard(board, member!) && <button aria-label={"Editar opções de " + c.name} onClick={() => setEditingColumn(c)}>Opções</button>}</th>
                        ))}
                        <th className="add-col">
                          <button
                            className="icon"
                            aria-label="Adicionar coluna"
                            onClick={() => addColumn()}
                          >
                            <Plus size={16} />
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {groupItems
                        .flatMap((i) => [
                          i,
                          ...items.filter((child) => child.parentId === i.id),
                        ])
                        .map((i) => (
                          <tr
                            key={i.id}
                            className={
                              selected.includes(i.id) ? "row-selected" : ""
                            }
                          >
                            <td className="check-cell">
                              <input
                                disabled={!canEditItem(board, i, member!)}
                                type="checkbox"
                                checked={selected.includes(i.id)}
                                onChange={(e) =>
                                  setSelected(
                                    e.target.checked
                                      ? [...selected, i.id]
                                      : selected.filter((id) => id !== i.id),
                                  )
                                }
                                aria-label={"Selecionar " + i.name}
                              />
                            </td>
                            <td className="item-name-cell">
                              <button onClick={() => open(i.id)}>
                                <span
                                  className={
                                    "item-check " +
                                    (i.status === "Feito" ? "done" : "")
                                  }
                                >
                                  {i.parentId ? (
                                    "↳"
                                  ) : i.status === "Feito" ? (
                                    <Check size={12} />
                                  ) : null}
                                </span>
                                <span>{i.name}</span>
                                <MessageSquare
                                  size={14}
                                  className="comment-icon"
                                />
                              </button>
                            </td>
                            <td>
                              <select
                                disabled={!canEditItem(board, i, member!)}
                                className="cell-select owner-select"
                                value={i.owner}
                                onChange={(e) =>
                                  act(() =>
                                    update(i, { owner: e.target.value }),
                                  )
                                }
                                aria-label={"Responsável por " + i.name}
                              >
                                <option value="">Não atribuído</option>
                                {state.members
                                  .filter((m) => m.active)
                                  .map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {m.name}
                                    </option>
                                  ))}
                              </select>
                              {i.responsiblePerson && (
                                <small>{i.responsiblePerson}</small>
                              )}
                            </td>
                            <td
                              className={"status-cell " + statusClass(i.status)}
                            >
                              <select
                                disabled={!canEditItem(board, i, member!)}
                                aria-label={"Status de " + i.name}
                                value={i.status}
                                onChange={(e) =>
                                  act(() =>
                                    update(i, {
                                      status: e.target.value as Status,
                                    }),
                                  )
                                }
                              >
                                {statuses.map((s) => (
                                  <option key={s}>{s}</option>
                                ))}
                              </select>
                            </td>
                            <td>
                              <label
                                className={
                                  "date-control " + (overdue(i) ? "late" : "")
                                }
                              >
                                <span>{dateLabel(i.due)}</span>
                                <CalendarDays size={12} />
                                <input
                                  disabled={!canEditItem(board, i, member!)}
                                  className={
                                    "cell-date " + (overdue(i) ? "late" : "")
                                  }
                                  aria-label={"Prazo de " + i.name}
                                  type="date"
                                  value={i.due}
                                  onChange={(e) =>
                                    act(() =>
                                      update(i, { due: e.target.value }),
                                    )
                                  }
                                />
                              </label>
                            </td>
                            <td>
                              <select
                                disabled={!canEditItem(board, i, member!)}
                                className={
                                  "cell-select priority priority-" + i.priority
                                }
                                value={i.priority}
                                aria-label={"Prioridade de " + i.name}
                                onChange={(e) =>
                                  act(() =>
                                    update(i, {
                                      priority: e.target.value as Priority,
                                    }),
                                  )
                                }
                              >
                                {priorities.map((p) => (
                                  <option key={p}>{p}</option>
                                ))}
                              </select>
                            </td>
                            {board.accessPolicy && (
                              <td>
                                <select
                                  aria-label={"Diretoria de " + i.name}
                                  value={i.department ?? ""}
                                  disabled={!canEditItem(board, i, member!)}
                                  onChange={(e) =>
                                    act(() =>
                                      update(i, { department: e.target.value }),
                                    )
                                  }
                                >
                                  <option value="">a confirmar</option>
                                  {departments.map((d) => (
                                    <option key={d}>{d}</option>
                                  ))}
                                </select>
                              </td>
                            )}
                            {board.columns.map((c) => (
                              <td key={c.id}>
                                {["select", "tags", "currency", "location"].includes(c.type) ? <ColumnValue board={board} column={c} value={i.values[c.id]} disabled={!canEditItem(board, i, member!)} label={c.name + " de " + i.name} change={value => act(() => update(i, { values: { ...i.values, [c.id]: value } }))} /> : c.type === "relation" ||
                                c.type === "mirror" ? (
                                  <RelationCell
                                    board={board}
                                    item={i}
                                    column={c}
                                    change={(value) =>
                                      act(() =>
                                        update(i, {
                                          values: {
                                            ...i.values,
                                            [c.id]: value,
                                          },
                                        }),
                                      )
                                    }
                                  />
                                ) : c.type === "formula" ? (
                                  <span>
                                    {formula(c.formula ?? "", {
                                      ...i.values,
                                      estimate: i.estimate,
                                      minutes: i.minutes,
                                    }) ?? "—"}
                                  </span>
                                ) : c.type === "checkbox" ? (
                                  <input
                                    disabled={!canEditItem(board, i, member!)}
                                    aria-label={c.name + " de " + i.name}
                                    type="checkbox"
                                    checked={!!i.values[c.id]}
                                    onChange={(e) =>
                                      act(() =>
                                        update(i, {
                                          values: {
                                            ...i.values,
                                            [c.id]: e.target.checked,
                                          },
                                        }),
                                      )
                                    }
                                  />
                                ) : (
                                  <input
                                    disabled={!canEditItem(board, i, member!)}
                                    className="cell-input"
                                    aria-label={c.name + " de " + i.name}
                                    type={
                                      c.type === "number"
                                        ? "number"
                                        : c.type === "date"
                                          ? "date"
                                          : c.type === "link"
                                            ? "url"
                                            : "text"
                                    }
                                    defaultValue={String(i.values[c.id] ?? "")}
                                    key={i.id + c.id + String(i.values[c.id])}
                                    onBlur={(e) => {
                                      const v =
                                        c.type === "number"
                                          ? Number(e.target.value)
                                          : e.target.value;
                                      if (v !== (i.values[c.id] ?? ""))
                                        act(() =>
                                          update(i, {
                                            values: {
                                              ...i.values,
                                              [c.id]: v,
                                            },
                                          }),
                                        );
                                    }}
                                  />
                                )}
                              </td>
                            ))}
                            <td>
                              <button
                                className="icon row-more"
                                onClick={() => open(i.id)}
                                aria-label={"Abrir " + i.name}
                              >
                                <MoreHorizontal size={16} />
                              </button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                <QuickAdd add={(name) => groupedAdd(name, group)} />
                {groupItems.length > 0 && (
                  <div className="group-footer">
                    <span>{groupItems.length} itens neste grupo</span>
                    <div className="status-distribution">
                      {statuses.map((s) => (
                        <i
                          key={s}
                          className={statusClass(s)}
                          title={s}
                          style={{
                            width:
                              (groupItems.filter((i) => i.status === s).length /
                                groupItems.length) *
                                100 +
                              "%",
                          }}
                        />
                      ))}
                    </div>
                    {board.columns.filter(c => c.type === "currency").map(c => <span key={c.id}>Soma {c.name}: {columnText(c, currencySum(items.filter(i => groupOf(i) === group), c.id))}</span>)}
                    <span>{percent(groupItems)}% concluído</span>
                  </div>
                )}
              </>
            )}
          </section>
        );
      })}
      <button className="new-group" onClick={() => addGroup()}>
        <Plus size={17} /> Adicionar grupo
      </button>
    </div>
  );
}
function QuickAdd({ add }: { add: (name: string) => Promise<unknown> }) {
  const [name, setName] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      className="quick-add"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim() || busy) return;
        setBusy(true);
        act(async () => {
          await add(name.trim());
          setName("");
        }).finally(() => setBusy(false));
      }}
    >
      <Plus size={15} />
      <input
        aria-label="Nome do novo item"
        placeholder="Adicionar item…"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      {name && (
        <button disabled={busy}>{busy ? "Salvando…" : "Adicionar"}</button>
      )}
    </form>
  );
}
