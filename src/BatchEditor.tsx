import { useState } from "react";
import { canEditItem, priorities, statuses, type Board, type Item } from "../shared/model";
import { type BatchResult, type BatchRow } from "../shared/batch";
import { useData } from "./data";
import { act, Modal } from "./ui";
export function BatchEditor({ board, items, initial = {}, close }: { board: Board; items: Item[]; initial?: Partial<Item>; close: () => void }) {
  const { api, demo, put, member, refresh } = useData();
  const [patch, setPatch] = useState<Partial<Item>>(initial), [preview, setPreview] = useState<BatchResult>(), [result, setResult] = useState<BatchResult>(), [busy, setBusy] = useState(false), [progress, setProgress] = useState(0), [operationId] = useState(crypto.randomUUID());
  const [undoMessage, setUndoMessage] = useState("");
  const [selected] = useState(() => items.slice(0, 20));
  const input = { operationId, items: selected.map(i => ({ itemId: i.id, updatedAt: i.updatedAt })), patch };
  function change(p: Partial<Item>) { setPatch(p); setPreview(undefined); }
  async function run(apply: boolean) {
    setBusy(true); setProgress(0);
    try {
      if (!Object.keys(patch).length) throw Error("Escolha pelo menos uma alteração.");
      let response: BatchResult;
      if (!demo) {
        const accumulated = new Map<string, BatchRow>();
        let remaining = selected.length + 1;
        do {
          response = await api<BatchResult>(`/boards/${board.id}/items/batch`, { method: "POST", body: JSON.stringify({ ...input, apply }) });
          for (const row of response.results) accumulated.set(row.itemId, { ...accumulated.get(row.itemId), ...row });
          setProgress(response.results.filter(row => row.state === "applied" || row.state === "failed").length);
          if (--remaining < 0) throw Error("Lote ainda pendente. Repita a confirmação para retomar a mesma operação.");
        } while (apply && response.hasMore);
        response = { ...response, results: [...accumulated.values()] };
      }
      else {
        const results: BatchRow[] = [];
        for (const item of selected) {
          if (!canEditItem(board, item, member!)) { results.push({ itemId: item.id, name: item.name, state: "failed", error: "Sem permissão de edição." }); continue; }
          const next = { ...item, ...patch, updatedAt: new Date().toISOString() };
          if (apply) await put("items", next);
          results.push({ itemId: item.id, name: item.name, state: apply ? "applied" : "ready", before: Object.fromEntries(Object.keys(patch).map(k => [k, (item as any)[k]])), after: patch, updatedAt: next.updatedAt });
          setProgress(results.length);
        }
        response = { operationId, applied: apply, results, atomic: false, hasMore: false };
      }
      if (apply) { setResult(response); refresh(); } else setPreview(response);
    } finally { setBusy(false); }
  }
  async function undo() {
    setBusy(true); let count = 0;
    try {
      for (const row of result?.results ?? []) {
        if (row.state !== "applied" || !row.updatedAt || !row.before) continue;
        const local = selected.find(i => i.id === row.itemId)!;
        if (demo) { await put("items", { ...local, ...row.before, updatedAt: new Date().toISOString() }); count++; continue; }
        const current = await api<Item>(`/boards/${board.id}/items/${row.itemId}`);
        if (current.updatedAt !== row.updatedAt) continue;
        const response = await api<BatchResult>(`/boards/${board.id}/items/batch`, { method: "POST", body: JSON.stringify({ operationId: crypto.randomUUID(), apply: true, items: [{ itemId: row.itemId, updatedAt: row.updatedAt }], patch: row.before }) });
        count += response.results.filter(r => r.state === "applied").length;
      }
      setUndoMessage(`${count} alterações desfeitas. Itens que mudaram depois foram preservados.`); refresh();
    } finally { setBusy(false); }
  }
  const display = (value: unknown) => value === "" ? "a definir" : value === true ? "sim" : value === false ? "não" : typeof value === "object" ? JSON.stringify(value) : String(value);
  return <Modal title="Alterar itens em lote" close={() => { if (!busy) close(); }} wide><div className="modal-body">
    <p>Até 20 itens por execução. Cada item é salvo separadamente; falhas não desfazem os sucessos. O lote altera somente os itens selecionados, sem reprogramar datas das dependências. Automações e avisos continuam ativos.{items.length > 20 && ` Selecionados ${items.length}: este lote contém os primeiros 20.`}</p>
    {!result && <div className="batch-fields"><label>Status<select disabled={busy} value={patch.status ?? ""} onChange={e => change({ ...patch, status: e.target.value as Item["status"] })}><option value="" disabled>Manter atual</option>{statuses.map(s => <option key={s}>{s}</option>)}</select></label>
      <label>Prioridade<select disabled={busy} value={patch.priority ?? ""} onChange={e => change({ ...patch, priority: e.target.value as Item["priority"] })}><option value="" disabled>Manter atual</option>{priorities.map(s => <option key={s}>{s}</option>)}</select></label>
      <label>Prazo<input disabled={busy} type="date" value={patch.due ?? ""} onChange={e => change({ ...patch, due: e.target.value })} /></label><button disabled={busy} onClick={() => change({ ...patch, due: "" })}>Retirar prazo</button>
      <label>Grupo<select disabled={busy} value={patch.group ?? ""} onChange={e => change({ ...patch, group: e.target.value })}><option value="" disabled>Manter atual</option>{board.groups.map(g => <option key={g}>{g}</option>)}</select></label>
      <button disabled={busy} onClick={() => change({ ...patch, archived: true })}>Arquivar selecionados</button><button disabled={busy} onClick={() => change({})}>Limpar alterações</button>
    </div>}
    <p role="status">{busy ? `Processando… ${progress ? `${progress}/${selected.length}` : ""}` : result ? "Execução concluída. Confira cada resultado." : "Gere a prévia antes de confirmar."}</p>
    {(result ?? preview)?.results.map(row => <article className="batch-result" key={row.itemId}><strong>{row.name || row.itemId}</strong> · {row.state === "failed" ? row.error : row.state === "applied" ? "Aplicado" : "Pronto para confirmar"}
      {row.after && Object.entries(row.after).map(([key, value]) => <p key={key}>{({ status: "Status", due: "Prazo", owner: "Responsável", priority: "Prioridade", archived: "Arquivado", group: "Grupo" } as Record<string, string>)[key] ?? key}: {display(row.before?.[key])} → {display(value)}</p>)}{row.calendarAffected && <p>O vínculo da Agenda será atualizado.</p>}</article>)}
    {!result && <><button className="secondary" disabled={busy} onClick={() => act(() => run(false))}>Gerar prévia</button><button className="primary" disabled={busy || !preview?.results.some(r => r.state === "ready")} onClick={() => act(() => run(true))}>Confirmar alterações</button></>}
    {result && !undoMessage && <button className="secondary" disabled={busy} onClick={() => act(undo)}>Desfazer alterações deste lote</button>}{undoMessage && <p role="status">{undoMessage}</p>}
  </div></Modal>;
}
