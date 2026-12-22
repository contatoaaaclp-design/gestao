import { useEffect, useState } from "react";
import { useData } from "./data";
import { Calendar } from "./board/Calendar";
import { departments } from "../shared/marine";
import { type Board, newItem } from "../shared/model";
import type { SearchHit } from "../worker/discovery";
import { act } from "./ui";
export function ConsolidatedCalendar({
  open,
}: {
  open: (board: Board, itemId?: string) => void;
}) {
  const { api, demo, state } = useData();
  const [events, setEvents] = useState<SearchHit[]>([]),
    [department, setDepartment] = useState(""),
    [loading, setLoading] = useState(false);
  async function load() {
    if (demo) return;
    setLoading(true);
    try {
      let cursor = "";
      const all: SearchHit[] = [];
      do {
        const page: { items: SearchHit[]; next: string } = await api(
          `/calendar${cursor ? "?cursor=" + encodeURIComponent(cursor) : ""}`,
        );
        all.push(...page.items);
        cursor = page.next;
      } while (cursor);
      setEvents(all);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    act(load);
  }, [demo]);
  const source: SearchHit[] = demo
    ? state.items
        .filter(
          (item) =>
            !item.deleted &&
            !item.archived &&
            !state.boards.find((b) => b.id === item.boardId)?.archived,
        )
        .flatMap((item) =>
          [
            item.due
              ? {
                  id: item.id,
                  boardId: item.boardId,
                  boardName:
                    state.boards.find((b) => b.id === item.boardId)?.name ?? "",
                  name: item.name,
                  kind: "deadline" as const,
                  date: item.due,
                  department: item.department ?? "",
                }
              : null,
            item.meetingDate
              ? {
                  id: item.id,
                  boardId: item.boardId,
                  boardName:
                    state.boards.find((b) => b.id === item.boardId)?.name ?? "",
                  name: item.name,
                  kind: "meeting" as const,
                  date: item.meetingDate,
                  department: item.department ?? "",
                }
              : null,
          ].filter((event): event is NonNullable<typeof event> => !!event),
        )
    : events;
  const visible = source.filter(
    (event) => !department || event.department === department,
  );
  const mapped = visible.map((event) => ({
    ...newItem(
      event.boardId,
      `${event.kind === "meeting" ? "Reunião" : "Prazo"}: ${event.name} · ${event.boardName}`,
      "",
    ),
    id: `${event.boardId}:${event.id}:${event.kind}`,
    due: event.date ?? "",
    department: event.department,
  }));
  return (
    <section className="settings-panel">
      <h1>Calendário consolidado</h1>
      <p>Prazos e reuniões de todos os quadros acessíveis e ativos.</p>
      <label>
        Diretoria
        <select
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
        >
          <option value="">Todas</option>
          {departments.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </label>
      <button
        className="secondary"
        disabled={loading}
        onClick={() => act(load)}
      >
        Atualizar calendário
      </button>
      <p role="status">
        {loading
          ? "Consultando todos os quadros…"
          : `${visible.length} datas confirmadas.`}
      </p>
      <Calendar
        items={mapped}
        open={(id) => {
          const item = mapped.find((item) => item.id === id),
            board = state.boards.find((b) => b.id === item?.boardId);
          if (board && item)
            open(
              board,
              visible.find(
                (event) =>
                  `${event.boardId}:${event.id}:${event.kind}` === item.id,
              )?.id,
            );
        }}
      />
    </section>
  );
}
