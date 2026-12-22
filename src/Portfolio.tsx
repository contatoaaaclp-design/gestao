import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { useData } from "./data";
import { visibleItems, percent } from "../shared/model";
import { act } from "./ui";
type Summary = {
  boardId: string;
  count: number;
  completed: number;
  moving: number;
  blocked: number;
  minutes: number;
  estimate: number;
  value: number;
};
export function Portfolio() {
  const { state, api, demo } = useData();
  const [summaries, setSummaries] = useState<Summary[]>([]),
    [loading, setLoading] = useState(false);
  const boards = state.boards.filter((b) => !b.archived);
  const data = demo
    ? boards.map((b) => {
        const items = visibleItems(
          state.items.filter((i) => i.boardId === b.id),
        );
        return {
          boardId: b.id,
          count: items.length,
          completed: items.filter((i) => i.status === "Feito").length,
          moving: items.filter((i) => i.status === "Em andamento").length,
          blocked: items.filter((i) => i.status === "Bloqueado").length,
          minutes: items.reduce((a, i) => a + i.minutes, 0),
          estimate: items.reduce((a, i) => a + i.estimate, 0),
          value: items.reduce((a, i) => a + (Number(i.values.valor) || 0), 0),
        };
      })
    : summaries;
  async function refresh() {
    setLoading(true);
    try {
      const result: Summary[] = [];
      for (const board of boards)
        result.push(await api<Summary>(`/boards/${board.id}/summary`));
      setSummaries(result);
    } finally {
      setLoading(false);
    }
  }
  return (
    <section className="portfolio">
      <div className="section-heading">
        <h2>Portfólio e painel entre quadros</h2>
        <button
          className="secondary small"
          disabled={loading}
          onClick={() => act(refresh)}
        >
          <RefreshCw size={15} />
          {loading ? "Calculando…" : "Atualizar portfólio"}
        </button>
      </div>
      <p className="hint">
        O portfólio consulta agregações de todos os itens dos quadros
        autorizados, sem depender das páginas abertas na tabela.
      </p>
      {data.length ? (
        <div
          className="table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Indicadores dos quadros"
        >
          <table className="portfolio-table">
            <thead>
              <tr>
                <th>Projeto / quadro</th>
                <th>Itens</th>
                <th>Progresso</th>
                <th>Em andamento</th>
                <th>Bloqueados</th>
                <th>Horas registradas</th>
              </tr>
            </thead>
            <tbody>
              {data.map((summary) => {
                const b = boards.find((b) => b.id === summary.boardId);
                return (
                  <tr key={summary.boardId}>
                    <td>
                      <span
                        className="board-dot"
                        style={{
                          background: b?.color,
                          display: "inline-block",
                          marginRight: 8,
                        }}
                      />
                      {b?.name}
                    </td>
                    <td>{summary.count}</td>
                    <td>
                      {summary.count
                        ? Math.round((summary.completed / summary.count) * 100)
                        : 0}
                      %
                    </td>
                    <td>{summary.moving}</td>
                    <td>{summary.blocked}</td>
                    <td>{(summary.minutes / 60).toFixed(1)} h</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="hint">Atualize para calcular o portfólio completo.</p>
      )}
    </section>
  );
}
