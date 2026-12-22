import { useEffect, useRef, useState } from "react";
import { widgetData, widgetKinds, type Widget } from "../shared/dashboard";
import { canAccess, type Item } from "../shared/model";
import { useData } from "./data";
import { act, dateLabel } from "./ui";
import { statementBalance, reais, type FinanceEntry, type FinanceSnapshot } from "../shared/finance";

export function PersonalDashboard() {
  const { state, member, demo, api } = useData();
  const [open, setOpen] = useState(false), [widgets, setWidgets] = useState<Widget[]>([]), [ready, setReady] = useState(false);
  const [boardId, setBoardId] = useState(""), [kind, setKind] = useState<Widget["kind"]>("due"), [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<Record<string, Item[]>>({}), [times, setTimes] = useState<Record<string, string>>({});
  const generation = useRef(0);
  const [balances, setBalances] = useState<Record<string, ReturnType<typeof statementBalance>>>({});
  const boards = state.boards.filter(b => !b.archived && member && canAccess(b, member.id, member.role, member.teamIds));
  const allowed = widgets.filter(w => boards.some(b => b.id === w.boardId) && (w.kind !== "balance" || (member?.role === "admin" && boards.some(b=>b.id===w.boardId&&b.accessPolicy==="mesa"&&b.id.endsWith("-financeiro")))));
  useEffect(()=>{if(kind==="balance"&&!boards.some(b=>b.id===boardId&&b.accessPolicy==="mesa"&&b.id.endsWith("-financeiro")))setKind("due");},[boardId,kind]);
  const access = JSON.stringify(boards.map(b => [b.id,b.updatedAt]));
  useEffect(() => { generation.current++; setRows({}); setTimes({}); setBalances({}); }, [access]);
  useEffect(() => {
    if (!open || !member) return;
    let live = true;
    setReady(false);
    act(async () => {
      const stored = demo ? JSON.parse(localStorage.getItem(`farol-dashboard-${member.id}`) ?? '{"widgets":[]}') : await api<{ widgets: Widget[] }>("/dashboard");
      if (live) { setWidgets(stored.widgets); setReady(true); }
    });
    return () => { live = false; generation.current++; };
  }, [open, member?.id]);
  async function save(next: Widget[]) {
    if (demo) localStorage.setItem(`farol-dashboard-${member!.id}`, JSON.stringify({ widgets: next }));
    else await api("/dashboard", { method: "PUT", body: JSON.stringify({ widgets: next }) });
    setWidgets(next);
  }
  async function load() {
    setBusy(true);
    const current = ++generation.current;
    try {
      setRows({}); setBalances({});
      const result: Record<string, Item[]> = {};
      const money: Record<string, ReturnType<typeof statementBalance>> = {};
      for (const id of new Set(allowed.filter(w=>w.kind==="balance").map(w=>w.boardId))) {
        const snapshot = demo ? null : await api<FinanceSnapshot|null>(`/boards/${id}/finance-snapshot`);
        const entries: FinanceEntry[] = [];
        if (snapshot) {
          let after = "";
          do {
            const page: {items:FinanceEntry[];next:string} = await api(`/boards/${id}/finance${after?"?after="+encodeURIComponent(after):""}`);
            if (generation.current !== current) return;
            entries.push(...page.items); after=page.next;
            if(entries.length>=1000 && after) throw Error("O widget financeiro aceita até 1.000 lançamentos. Nenhum saldo parcial foi exibido.");
          } while(after);
        }
        money[id]=statementBalance(snapshot,entries);
      }
      for (const id of new Set(allowed.filter(w => w.kind !== "balance").map(w => w.boardId))) {
        const all: Item[] = [];
        if (demo) all.push(...state.items.filter(i => i.boardId === id));
        else {
          let pageToken = "";
          do {
            const page: { items: Item[]; nextPageToken: string } = await api(`/boards/${id}/items${pageToken ? "?pageToken=" + encodeURIComponent(pageToken) : ""}`);
            if (generation.current !== current) return;
            all.push(...page.items); pageToken = page.nextPageToken;
            if (all.length >= 1000 && pageToken) throw Error("Este painel aceita até 1.000 itens por quadro. Nenhuma contagem parcial foi exibida.");
          } while (pageToken);
        }
        result[id] = all;
      }
      if (current === generation.current) { setRows(result); setBalances(money); setTimes(Object.fromEntries(Object.keys(result).map(id => [id, new Date().toLocaleTimeString("pt-BR", {hour:"2-digit",minute:"2-digit"})]))); }
    } finally { setBusy(false); }
  }
  return <section className="portfolio personal-dashboard">
    <button className="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>Meu painel configurável</button>
    {open && <>
      <p>Até 24 widgets. Dados consultados ao atualizar, sem atualização periódica. Prazos e responsáveis ausentes continuam a definir.</p>
      <div className="form-grid">
        <label>Quadro do widget<select value={boardId} onChange={e => setBoardId(e.target.value)}><option value="">Escolha um quadro</option>{boards.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        <label>Indicador<select aria-label="Indicador" value={kind} onChange={e => setKind(e.target.value as Widget["kind"])}>{Object.entries(widgetKinds).filter(([key]) => key !== "balance" || (member?.role === "admin" && boardId.endsWith("-financeiro"))).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <button disabled={!ready || busy || !boardId || allowed.length >= 24} onClick={() => act(() => save([...allowed, { id: crypto.randomUUID(), boardId, kind }]))}>Adicionar widget</button>
        <button disabled={!ready || busy || !allowed.length} onClick={() => act(load)}>{busy ? "Consultando…" : "Atualizar widgets"}</button>
      </div>
      <div className="widget-grid">{allowed.map(w => {
        const board = boards.find(b => b.id === w.boardId)!;
        const values = rows[w.boardId] ? widgetData(board, rows[w.boardId], w.kind) : null;
        return <article className="settings-panel" key={w.id}><h3>{widgetKinds[w.kind]}</h3><p>{board.name}</p>
          <button disabled={busy} aria-label={"Remover widget " + widgetKinds[w.kind] + " de " + board.name} onClick={() => act(() => save(allowed.filter(a => a.id !== w.id)))}>Remover</button>
          {w.kind === "balance" ? <p>{balances[w.boardId]?.balance != null && <strong>{reais(balances[w.boardId].balance!)} · </strong>}{balances[w.boardId]?.note ?? "Atualize para consultar o último extrato."}</p> : !values ? <p>Atualize para consultar.</p> : <><small>Dados de {times[w.boardId]}</small>{Array.isArray(values) ? <><p>{values.length} itens{w.kind === "deadlines" ? " (até 20 próximos prazos)" : ""}</p><ul>{values.map(i => <li key={i.id}>{i.name} · {i.due ? dateLabel(i.due) : "prazo a definir"}</li>)}</ul></> : <dl>{Object.entries(values).map(([label,total]) => <div key={label}><dt>{w.kind === "owner" ? state.members.find(m => m.id === label)?.name ?? label : label}</dt><dd>{total}</dd></div>)}</dl>}</>}
        </article>;
      })}</div>
    </>}
  </section>;
}
