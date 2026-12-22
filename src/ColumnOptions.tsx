import { useState } from "react";
import { replaceOption } from "../shared/columns";
import type { Board, Column } from "../shared/model";
import { useData } from "./data";
import { act, Modal } from "./ui";

export function ColumnOptions({ board, column, close }: { board: Board; column: Column; close: () => void }) {
  const { api, put, demo, state } = useData();
  const [options, setOptions] = useState(column.options ?? []), [busy, setBusy] = useState(false);
  async function update(optionId: string, action: "rename" | "delete") {
    const original = column.options!.find(o => o.id === optionId)!;
    const next = options.find(o => o.id === optionId)!;
    const path = `/boards/${board.id}/columns/${column.id}/options/${optionId}`;
    const affected = demo ? { affectedItems: state.items.filter(i => i.boardId === board.id && replaceOption(column, i.values, original.name, "")).length, affectedTemplates: 0 } : await api<{ affectedItems: number; affectedTemplates: number }>(path);
    if (action === "delete" && !window.confirm(`Excluir “${original.name}”? ${affected.affectedItems} itens e ${affected.affectedTemplates} modelos afetados. Somente esse valor será removido e registrado no histórico.`)) return;
    setBusy(true);
    try {
      if (demo) {
        for (const item of state.items.filter(i => i.boardId === board.id)) {
          const values = replaceOption(column, item.values, original.name, action === "delete" ? "" : next.name.trim());
          if (values) await put("items", { ...item, values, updatedAt: new Date().toISOString() });
        }
        await put("boards", { ...board, columns: board.columns.map(c => c.id === column.id ? { ...c, options: options.filter(o => action !== "delete" || o.id !== optionId) } : c), updatedAt: new Date().toISOString() });
      } else await api(path, { method: "POST", body: JSON.stringify({ action, name: next.name.trim(), color: next.color, confirmedItems: affected.affectedItems, confirmedTemplates: affected.affectedTemplates, expectedUpdatedAt: board.updatedAt }) });
      close();
    } finally { setBusy(false); }
  }
  return <Modal title={"Opções de " + column.name} close={close}><div className="modal-body">
    {options.map(o => <fieldset key={o.id}><legend>Opção</legend><label>Nome da opção<input maxLength={120} value={o.name} onChange={e => setOptions(options.map(v => v.id === o.id ? { ...v, name: e.target.value } : v))} /></label><label>Cor da opção<input type="color" value={o.color} onChange={e => setOptions(options.map(v => v.id === o.id ? { ...v, color: e.target.value } : v))} /></label>
      <button disabled={busy || !o.name.trim()} onClick={() => act(() => update(o.id, "rename"), "Opção atualizada.")}>Salvar opção</button><button disabled={busy} onClick={() => act(() => update(o.id, "delete"))}>Excluir opção</button>
    </fieldset>)}
    <button disabled={busy || options.length >= 100} onClick={() => act(async () => { await put("boards", { ...board, columns: board.columns.map(c => c.id === column.id ? { ...c, options: [...(c.options ?? []), { id: crypto.randomUUID(), name: `Nova opção ${options.length + 1}`, color: "#176b83" }] } : c), updatedAt: new Date().toISOString() }); close(); })}>Adicionar opção</button>
  </div></Modal>;
}
