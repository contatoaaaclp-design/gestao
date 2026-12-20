import { useState } from "react";
import { type Item } from "../shared/model";
export function Burndown({ items }: { items: Item[] }) {
  const sprints = [
    ...new Set(items.map((i) => i.sprint).filter(Boolean)),
  ] as string[];
  const [selected, setSelected] = useState("");
  const sprint = selected || sprints[0];
  const tasks = items.filter((i) => i.sprint === sprint);
  const starts = tasks.filter((i) => i.start).map((i) => Date.parse(i.start));
  const ends = tasks.filter((i) => i.due).map((i) => Date.parse(i.due));
  if (!starts.length || !ends.length)
    return (
      <article className="chart-card">
        <h3>Burndown</h3>
        <p className="hint">
          Atribua uma sprint, início, prazo e estimativa aos itens para
          acompanhar o trabalho restante.
        </p>
      </article>
    );
  const first = Math.min(...starts),
    last = Math.max(first, ...ends),
    days = Math.min(90, Math.max(1, Math.ceil((last - first) / 86400000)));
  const total = tasks.reduce((sum, i) => sum + i.estimate, 0) || 1;
  const points = Array.from({ length: days + 1 }, (_, n) => {
    const t = first + n * 86400000 + 86399999;
    return {
      day: new Date(first + n * 86400000).toISOString().slice(0, 10),
      remaining: tasks
        .filter((i) => !i.completedAt || Date.parse(i.completedAt) > t)
        .reduce((a, i) => a + i.estimate, 0),
    };
  });
  const path = points
    .map(
      (p, n) => `${30 + (n / days) * 440},${160 - (p.remaining / total) * 135}`,
    )
    .join(" ");
  return (
    <article className="chart-card">
      <div className="section-heading">
        <h3>Burndown</h3>
        <select
          aria-label="Sprint do burndown"
          value={sprint}
          onChange={(e) => setSelected(e.target.value)}
        >
          {sprints.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <svg
        viewBox="0 0 500 190"
        role="img"
        aria-label={"Horas restantes na " + sprint}
        style={{ width: "100%" }}
      >
        <path d="M30 20V160H470" fill="none" stroke="#e8e5f2" />
        <path
          d="M30 25L470 160"
          fill="none"
          stroke="#d9d2ef"
          strokeDasharray="5 5"
        />
        <polyline points={path} stroke="#8270dd" strokeWidth="3" fill="none" />
        <text x="10" y="18" fontSize="11" fill="#a0a5b7">
          {total}h
        </text>
        <text x="30" y="182" fontSize="11" fill="#a0a5b7">
          {points[0].day}
        </text>
        <text x="395" y="182" fontSize="11" fill="#a0a5b7">
          {points.at(-1)?.day}
        </text>
      </svg>
      <small>
        Linha roxa: horas ainda não concluídas. Tracejado: ritmo ideal. Janela
        de até 90 dias.
      </small>
    </article>
  );
}
