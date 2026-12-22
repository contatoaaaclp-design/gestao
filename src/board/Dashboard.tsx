import { type Board, type Item, percent, statuses } from "../../shared/model";
import { slaBreached } from "../../shared/service";
import { Burndown } from "../Burndown";
import { useData } from "../data";
import { money } from "../ui";
import { statusClass } from "./status";
export function Dashboard({ items, board }: { items: Item[]; board: Board }) {
  const module = board.module;
  const { state } = useData();
  const totalValue = items.reduce(
      (a, i) => a + (Number(i.values.valor) || 0),
      0,
    ),
    forecast = items.reduce(
      (a, i) =>
        a +
        ((Number(i.values.valor) || 0) *
          Math.min(100, Math.max(0, Number(i.values.chance) || 0))) /
          100,
      0,
    );
  return (
    <>
      <div className="stat-grid dashboard-stats">
        {[
          { label: "Total de itens", value: String(items.length) },
          { label: "Progresso", value: percent(items) + "%" },
          {
            label:
              module === "crm" ? "Valor em oportunidades" : "Tempo registrado",
            value:
              module === "crm"
                ? money(totalValue)
                : (items.reduce((a, i) => a + i.minutes, 0) / 60).toFixed(1) +
                  " h",
          },
          {
            label:
              module === "crm"
                ? "Previsão ponderada"
                : module === "service"
                  ? "SLAs vencidos"
                  : "Estimativa total",
            value:
              module === "crm"
                ? money(forecast)
                : module === "service"
                  ? String(items.filter((i) => slaBreached(i, board)).length)
                  : items.reduce((a, i) => a + i.estimate, 0) + " h",
          },
        ].map((s) => (
          <article className="stat-card" key={s.label}>
            <div>{s.label}</div>
            <strong>{s.value}</strong>
          </article>
        ))}
      </div>
      <div className="chart-grid">
        {module === "crm" && (
          <article className="chart-card">
            <h3>Meta de receita</h3>
            <strong>
              {money(
                items
                  .filter((i) => i.status === "Feito" || i.group === "Ganhos")
                  .reduce((sum, i) => sum + (Number(i.values.valor) || 0), 0),
              )}{" "}
              / {money(board.goal ?? 0)}
            </strong>
            <p className="hint">
              Configure a meta nas configurações do quadro. Negócios concluídos
              ou no grupo Ganhos contam como receita realizada.
            </p>
          </article>
        )}
        {module === "dev" && <Burndown items={items} />}
        <article className="chart-card">
          <h3>Trabalho por status</h3>
          {statuses.map((s) => (
            <div className="bar-chart-row" key={s}>
              <span>{s}</span>
              <div>
                <i
                  className={statusClass(s)}
                  style={{
                    width:
                      (items.length
                        ? (items.filter((i) => i.status === s).length /
                            items.length) *
                          100
                        : 0) + "%",
                  }}
                />
              </div>
              <strong>{items.filter((i) => i.status === s).length}</strong>
            </div>
          ))}
        </article>
        <article className="chart-card">
          <h3>Distribuição da equipe</h3>
          {state.members
            .filter((m) => m.active)
            .map((m) => (
              <div className="bar-chart-row" key={m.id}>
                <span>{m.name.split(" ")[0]}</span>
                <div>
                  <i
                    style={{
                      background: "#7464ed",
                      width:
                        (items.length
                          ? (items.filter((i) => i.owner === m.id).length /
                              items.length) *
                            100
                          : 0) + "%",
                    }}
                  />
                </div>
                <strong>{items.filter((i) => i.owner === m.id).length}</strong>
              </div>
            ))}
        </article>
        {module === "dev" && (
          <article className="chart-card">
            <h3>Sprints e velocidade entregue</h3>
            {[...new Set(items.map((i) => i.sprint).filter(Boolean))].map(
              (s) => (
                <div className="restore-row" key={s}>
                  <span>{s}</span>
                  <strong>
                    {items
                      .filter((i) => i.sprint === s && i.status === "Feito")
                      .reduce((a, i) => a + i.estimate, 0)}{" "}
                    /{" "}
                    {items
                      .filter((i) => i.sprint === s)
                      .reduce((a, i) => a + i.estimate, 0)}{" "}
                    h
                  </strong>
                </div>
              ),
            )}
            <small>
              Estimativas em horas; soma das entregas concluídas por sprint.
            </small>
          </article>
        )}
      </div>
    </>
  );
}
