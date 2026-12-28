import { useEffect, useState } from "react";
import type { Board } from "../shared/model";
import { canEditBoard } from "../shared/model";
import type { SavedView, ViewConfig } from "../shared/saved-views";
import { useData } from "./data";
import { act, Modal } from "./ui";
export function SavedViews({ board, config, apply }: { board: Board; config: ViewConfig; apply: (config: ViewConfig) => void }) {
  const { api, demo, member } = useData();
  const [views, setViews] = useState<SavedView[]>([]), [open, setOpen] = useState(false), [name, setName] = useState(""), [shared, setShared] = useState(false), [error, setError] = useState("");
  const key = `farol-saved-views-${member!.id}-${board.id}`;
  useEffect(() => {
    let active = true;
    setViews([]); setError("");
    if (demo) { try { setViews(JSON.parse(localStorage.getItem(key) ?? "[]")); } catch {} return; }
    api<{ items: SavedView[] }>(`/boards/${board.id}/saved-views`).then(v => { if (!Array.isArray(v.items)) throw Error("Resposta inválida."); if (active) setViews(v.items); }).catch(() => { if (active) setError("Não foi possível carregar as visualizações."); });
    return () => { active = false; };
  }, [board.id, demo]);
  async function save() {
    const value: SavedView = { id: crypto.randomUUID(), name: name.trim(), shared, config, userId: member!.id, updatedAt: new Date().toISOString() };
    if (!value.name) throw Error("Informe um nome.");
    if (!demo) await api(`/boards/${board.id}/saved-views/${value.id}`, { method: "PUT", body: JSON.stringify({ name: value.name, shared, config }) });
    const next = [...views, value]; setViews(next);
    if (demo) localStorage.setItem(key, JSON.stringify(next));
    setOpen(false); setName("");
  }
  return <div className="saved-views">
    <label>Visualizações<select aria-label="Visualizações salvas" value="" onChange={e => { const v = views.find(v => v.id === e.target.value); if (v) apply(v.config); }}><option value="">Abrir visualização…</option>{views.map(v => <option key={v.id} value={v.id}>{v.name}{v.shared ? " · equipe" : " · pessoal"}</option>)}</select></label>
    <button className="secondary small" disabled={board.readOnly} onClick={() => setOpen(true)}>Salvar como…</button>
    {error && <span role="status">{error}</span>}
    {open && <Modal title="Salvar visualização" close={() => setOpen(false)}><div className="modal-body"><label>Nome<input value={name} maxLength={80} onChange={e => setName(e.target.value)} /></label>
      {canEditBoard(board, member!) && <label><input type="checkbox" checked={shared} onChange={e => setShared(e.target.checked)} />Disponível para a equipe com acesso ao quadro</label>}
      <p>Em produção, visualizações pessoais ficam disponíveis nos seus outros aparelhos.</p><button className="primary" onClick={() => act(save, "Visualização salva.")}>Salvar visualização</button></div></Modal>}
  </div>;
}
