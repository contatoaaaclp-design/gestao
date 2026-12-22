import { type Item, criticalPath } from "../../shared/model";
import { Empty, dateLabel } from "../ui";
import { statusClass } from "./status";
export function Gantt({
  items,
  open,
}: {
  items: Item[];
  open: (id: string) => void;
}) {
  const dated = items.filter((i) => i.start && i.due);
  if (!dated.length)
    return (
      <Empty title="Adicione início e prazo aos itens">
        O cronograma e o caminho crítico aparecem aqui.
      </Empty>
    );
  const first = Math.min(...dated.map((i) => Date.parse(i.start))),
    last = Math.max(...dated.map((i) => Date.parse(i.due))),
    range = Math.max(86400000, last - first + 86400000);
  let critical: string[] = [];
  try {
    critical = criticalPath(dated);
  } catch {}
  return (
    <div className="gantt">
      <div className="section-heading">
        <h3>Cronograma de entregas</h3>
        <span>Contorno vermelho: caminho crítico · ◆ marco sem duração</span>
      </div>
      <header>
        <span>Item</span>
        <span>
          {dateLabel(new Date(first).toISOString().slice(0, 10))} —{" "}
          {dateLabel(new Date(last).toISOString().slice(0, 10))}
        </span>
      </header>
      {dated.map((i) => (
        <div className="gantt-row" key={i.id}>
          <button onClick={() => open(i.id)}>{i.name}{i.dependencies.length > 0 && <small> · Depende de: {i.dependencies.map(id => items.find(item => item.id === id)?.name ?? "item indisponível").join(", ")}</small>}</button>
          <div className="gantt-track">
            <button
              title={`${i.start} a ${i.due}`}
              aria-label={`${i.start === i.due ? "◆ Marco" : dateLabel(i.due)}: Abrir ${i.name}`}
              onClick={() => open(i.id)}
              className={
                statusClass(i.status) +
                (critical.includes(i.id) ? " critical" : "")
              }
              style={{
                left: ((Date.parse(i.start) - first) / range) * 100 + "%",
                width:
                  Math.max(
                    2,
                    ((Date.parse(i.due) - Date.parse(i.start) + 86400000) /
                      range) *
                      100,
                  ) + "%",
              }}
            >
              {i.start === i.due ? "◆" : dateLabel(i.due)}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
