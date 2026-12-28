import { useState } from "react";
import type { Board } from "../shared/model";
import { useData } from "./data";
import { act } from "./ui";
type Entry = { id: string; name: string; state: string; error: string | null; fallbackReason: string | null; actualDepartment: string | null; intendedDepartment: string | null; nextAttemptAt: string | null; canRetry: boolean };
export function CalendarQueue({ board, open }: { board: Board; open: (id: string) => void }) {
  const { api, demo } = useData();
  const [items, setItems] = useState<Entry[]>([]), [cursor, setCursor] = useState(""), [loaded, setLoaded] = useState(false), [busy, setBusy] = useState(false);
  if (demo) return null;
  async function load(more = false) {
    setBusy(true);
    try { const page = await api<{ items: Entry[]; nextPageToken: string }>(`/boards/${board.id}/google/queue${more && cursor ? "?pageToken=" + encodeURIComponent(cursor) : ""}`); setItems(old => more ? [...old, ...page.items] : page.items); setCursor(page.nextPageToken); setLoaded(true); } finally { setBusy(false); }
  }
  return <details className="calendar-queue"><summary>Pendências da Agenda</summary><p>Vínculos pendentes, erros e uso da Agenda da mesa neste quadro. A consulta é paginada.</p><button disabled={busy} className="secondary small" onClick={() => act(() => load())}>Consultar / atualizar</button>
    {items.map(item => <article key={item.id}><button className="link" onClick={() => open(item.id)}>{item.name}</button><p>{item.intendedDepartment || "Destino a definir"} → {item.actualDepartment || "Aguardando envio"} · {item.state}</p>{(item.error || item.fallbackReason) && <p>{item.error || item.fallbackReason}</p>}{item.nextAttemptAt && <p>A partir de {new Date(item.nextAttemptAt).toLocaleString("pt-BR")}</p>}{item.canRetry && <button disabled={busy} onClick={() => act(async () => { setBusy(true); try { await api(`/boards/${board.id}/items/${item.id}/google/calendar`, { method: "POST" }); } finally { setBusy(false); } await load(); })}>Tentar novamente</button>}</article>)}
    {loaded && !items.length && <p role="status">Sem pendências nesta página.{cursor ? " Continue a consulta para conferir o restante." : ""}</p>}{cursor && <button disabled={busy} onClick={() => act(() => load(true))}>Consultar próxima página</button>}
  </details>;
}
