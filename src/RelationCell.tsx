import { type Board, type Item, type Column } from "../shared/model";
import { useData } from "./data";
export function RelationCell({
  board,
  item,
  column,
  change,
}: {
  board: Board;
  item: Item;
  column: Column;
  change: (value: string) => void;
}) {
  const { state } = useData();
  const relation =
    column.type === "relation"
      ? column
      : board.columns.find((c) => c.id === column.relationColumnId);
  if (!relation) return <span>—</span>;
  const target = state.boards.find((b) => b.id === relation.targetBoardId);
  if (!target)
    return (
      <span title="Você não tem acesso ao quadro relacionado.">Sem acesso</span>
    );
  const candidates = state.items.filter(
    (i) => i.boardId === target.id && !i.deleted && !i.archived,
  );
  if (column.type === "relation")
    return (
      <select
        className="cell-select"
        aria-label={column.name + " de " + item.name}
        value={String(item.values[column.id] ?? "")}
        onChange={(e) => change(e.target.value)}
      >
        <option value="">Selecionar item</option>
        {candidates.map((i) => (
          <option key={i.id} value={i.id}>
            {i.name}
          </option>
        ))}
      </select>
    );
  const linked = candidates.find((i) => i.id === item.values[relation.id]);
  const value = linked
    ? column.mirrorColumnId === "name"
      ? linked.name
      : column.mirrorColumnId === "status"
        ? linked.status
        : column.mirrorColumnId === "estimate"
          ? linked.estimate
          : linked.values[column.mirrorColumnId ?? ""]
    : null;
  return (
    <span
      className="mirror-value"
      title="Valor do item relacionado, atualizado em tempo real."
    >
      {value == null ? "—" : String(value)}
    </span>
  );
}
