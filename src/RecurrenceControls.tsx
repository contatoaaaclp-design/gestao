import { useState } from "react";
import { useData } from "./data";
import {
  type Board,
  canEditBoard,
  canAccess,
  localDate,
} from "../shared/model";
import type { ItemTemplate } from "../shared/marine";
import type { Recurrence } from "../shared/recurrence";
import { act } from "./ui";
export function RecurrenceControls({
  board,
  template,
}: {
  board: Board;
  template: ItemTemplate;
}) {
  const { api, state, member, demo } = useData();
  const [frequency, setFrequency] = useState<Recurrence["frequency"]>(
      template.recurrence?.frequency ?? "weekly",
    ),
    [start, setStart] = useState(template.recurrence?.start ?? localDate()),
    [owner, setOwner] = useState(template.recurrence?.owner ?? ""),
    [enabled, setEnabled] = useState(template.recurrence?.enabled ?? false),
    [next, setNext] = useState(template.recurrence?.next ?? "");
  if (demo || !member || !canEditBoard(board, member)) return null;
  return (
    <form
      className="invite-form"
      onSubmit={(e) => {
        e.preventDefault();
        act(async () => {
          const result = await api<ItemTemplate>(
            `/marine/boards/${board.id}/templates/${template.id}/recurrence`,
            {
              method: "PUT",
              body: JSON.stringify({ frequency, start, owner, enabled }),
            },
          );
          setNext(result.recurrence?.next ?? "");
        }, "Recorrência salva.");
      }}
    >
      <h4>Recorrência do modelo</h4>
      <div className="form-grid">
        <label>
          Frequência
          <select
            value={frequency}
            onChange={(e) =>
              setFrequency(e.target.value as Recurrence["frequency"])
            }
          >
            <option value="weekly">Semanal</option>
            <option value="fortnightly">Quinzenal</option>
            <option value="monthly">Mensal</option>
          </select>
        </label>
        <label>
          Primeira ocorrência
          <input
            type="date"
            required
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label>
          Responsável
          <select value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">A confirmar</option>
            {state.members
              .filter(
                (m) => m.active && canAccess(board, m.id, m.role, m.teamIds),
              )
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
        </label>
      </div>
      <label className="check-label">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
        />
        Gerar automaticamente
      </label>
      <p>
        {next
          ? `Próxima ocorrência: ${next.split("-").reverse().join("/")}`
          : "Nenhuma recorrência salva."}
      </p>
      <button className="secondary">Salvar recorrência</button>
    </form>
  );
}
