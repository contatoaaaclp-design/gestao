import { useEffect, useState } from "react";
import { useData } from "./data";
import { type Board } from "../shared/model";
import type { SearchHit } from "../worker/discovery";
export function GlobalSearch({
  open,
}: {
  open: (board: Board, itemId?: string) => void;
}) {
  const { api, state } = useData();
  const [query, setQuery] = useState(""),
    [items, setItems] = useState<SearchHit[]>([]),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setItems([]);
    setError("");
    if (query.trim().length < 2) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        let cursor = "";
        const all: SearchHit[] = [];
        do {
          const page: { items: SearchHit[]; next: string } = await api(
            `/search?q=${encodeURIComponent(query)}${cursor ? "&cursor=" + encodeURIComponent(cursor) : ""}`,
            { signal: controller.signal },
          );
          if (cancelled) return;
          all.push(...page.items);
          setItems([...all]);
          cursor = page.next;
        } while (cursor);
      } catch (error) {
        if (!cancelled)
          setError(error instanceof Error ? error.message : "Falha na busca.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, api]);
  return (
    <div className="modal-body">
      <label>
        Buscar em todos os quadros acessíveis
        <input
          autoFocus
          value={query}
          maxLength={120}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Nome, descrição ou notas…"
        />
      </label>
      <p role="status">
        {loading
          ? `Consultando quadros… ${items.length} resultados até agora.`
          : query.trim().length < 2
            ? "Digite pelo menos dois caracteres."
            : `${items.length} resultados.`}
      </p>
      {error && <p role="alert">{error}</p>}
      {items.map((item) => (
        <button
          className="search-result"
          key={item.kind + item.boardId + item.id}
          onClick={() => {
            const board = state.boards.find((b) => b.id === item.boardId);
            if (board) open(board, item.kind === "item" ? item.id : undefined);
          }}
        >
          <span>
            <strong>{item.name}</strong>
            <small>{item.boardName}</small>
          </span>
        </button>
      ))}
    </div>
  );
}
