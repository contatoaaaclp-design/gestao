import type { Item } from "../../shared/model";
import { useData } from "../data";
import { Avatar } from "../ui";
export function Workload({ items }: { items: Item[] }) {
  const { state } = useData();
  return (
    <div className="chart-card workload">
      <h3>Capacidade da equipe</h3>
      <p className="hint">
        Estimativa restante dos itens filtrados em relação à capacidade semanal.
        Ajuste o período no planejamento antes de comparar.
      </p>
      {state.members
        .filter((m) => m.active)
        .map((m) => {
          const assigned = items.filter(
              (i) => i.owner === m.id && i.status !== "Feito",
            ),
            hours = assigned.reduce(
              (a, i) => a + Math.max(0, i.estimate - i.minutes / 60),
              0,
            ),
            pct = m.capacity ? (hours / m.capacity) * 100 : 0;
          return (
            <div className="workload-row" key={m.id}>
              <Avatar name={m.name} />
              <strong>{m.name}</strong>
              <span>{assigned.length} itens</span>
              <div className="capacity-track">
                <i
                  style={{
                    width: Math.min(100, pct) + "%",
                    background: pct > 100 ? "#dd695d" : "#7464ed",
                  }}
                />
              </div>
              <span className={pct > 100 ? "late" : ""}>
                {hours.toFixed(1)} / {m.capacity} h
              </span>
            </div>
          );
        })}
    </div>
  );
}
