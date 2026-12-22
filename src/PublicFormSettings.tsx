import { useEffect, useState } from "react";
import { defaultForm, fieldTypes, type PublicForm, type FormField } from "../shared/forms";
import type { Board } from "../shared/model";
import { useData } from "./data";
import { act, download, Modal } from "./ui";

const names: Record<string, string> = { text: "Texto curto", textarea: "Texto longo", email: "E-mail", tel: "Telefone/WhatsApp", number: "Número", date: "Data", select: "Seleção única", multiselect: "Seleção múltipla", checkbox: "Caixa de seleção", file: "Anexo" };
export function PublicFormSettings({ board, close }: { board: Board; close: () => void }) {
  const { api } = useData();
  const [config, setConfig] = useState<PublicForm>(() => board.publicForm ?? defaultForm(board));
  const [url, setUrl] = useState(""), [count, setCount] = useState(0), [busy, setBusy] = useState(false);
  useEffect(() => { act(async () => { const r = await api<{ config: PublicForm; url: string; count: number }>(`/boards/${board.id}/form`); setConfig(r.config); setUrl(r.url); setCount(r.count); }); }, [board.id]);
  const patch = (p: Partial<PublicForm>) => setConfig(v => ({ ...v, ...p }));
  const field = (id: string, p: Partial<FormField>) => patch({ fields: config.fields.map(f => f.id === id ? { ...f, ...p } : f) });
  async function save(regenerate = false) {
    setBusy(true);
    try { const r = await api<{ url: string }>(`/boards/${board.id}/form`, { method: "POST", body: JSON.stringify({ config, regenerate }) }); setUrl(r.url); }
    finally { setBusy(false); }
  }
  return <Modal title="Formulário público" close={close} wide><form className="modal-body" onSubmit={e => { e.preventDefault(); act(() => save(), "Formulário salvo."); }}>
    <p>{count} respostas recebidas. Os anexos ficam privados para quem acessa o quadro.</p>
    <label>Título<input required maxLength={240} value={config.title} onChange={e => patch({ title: e.target.value })} /></label>
    <label>Descrição do formulário<textarea maxLength={3000} value={config.description} onChange={e => patch({ description: e.target.value })} /></label>
    <label>Mensagem de confirmação<textarea required maxLength={3000} value={config.confirmation} onChange={e => patch({ confirmation: e.target.value })} /></label>
    <label>Grupo de destino<select value={config.group} onChange={e => patch({ group: e.target.value })}>{board.groups.map(g => <option key={g}>{g}</option>)}</select></label>
    <label><input type="checkbox" checked={config.open} onChange={e => patch({ open: e.target.checked })} /> Receber respostas</label>
    <label>Encerramento opcional (horário deste dispositivo)<input type="datetime-local" value={config.closesAt ? new Date(Date.parse(config.closesAt) - new Date(config.closesAt).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ""} onChange={e => patch({ closesAt: e.target.value ? new Date(e.target.value).toISOString() : "" })} /></label>
    <label><input type="checkbox" checked={config.requireEmail} onChange={e => patch({ requireEmail: e.target.checked })} /> Exigir campo de e-mail obrigatório e válido</label>
    {config.fields.map((f, n) => <fieldset key={f.id}><legend>Campo {n + 1}</legend>
      <label>Rótulo<input required maxLength={120} value={f.label} onChange={e => field(f.id, { label: e.target.value })} /></label>
      <label>Tipo<select value={f.type} onChange={e => field(f.id, { type: e.target.value as FormField["type"] })}>{fieldTypes.map(t => <option key={t} value={t}>{names[t]}</option>)}</select></label>
      <label>Guardar em<select value={f.target} onChange={e => {
        const target = e.target.value, c = board.columns.find(c => c.id === target);
        const type = c ? ({ text: "text", number: "number", date: "date", checkbox: "checkbox", link: "text", select: "select", tags: "multiselect", currency: "number" } as Partial<Record<string, FormField["type"]>>)[c.type] : target === "description" ? "textarea" : f.type;
        field(f.id, { target, type: type ?? f.type, ...(c && "options" in c ? { options: c.options?.map(o => o.name) ?? [] } : {}) });
      }}><option value="">Campo extra no detalhe</option><option value="name">Assunto do item</option><option value="description">Descrição do item</option>{board.columns.filter(c => !["formula", "mirror", "relation"].includes(c.type)).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>Ajuda<input maxLength={500} value={f.help} onChange={e => field(f.id, { help: e.target.value })} /></label>
      <label><input type="checkbox" checked={f.required} onChange={e => field(f.id, { required: e.target.checked })} /> Obrigatório</label>
      {["select", "multiselect"].includes(f.type) && <label>Opções (uma por linha)<textarea value={f.options.join("\n")} onChange={e => field(f.id, { options: e.target.value.split("\n") })} /></label>}
      <button type="button" disabled={!n} onClick={() => { const fields = [...config.fields]; [fields[n - 1], fields[n]] = [fields[n], fields[n - 1]]; patch({ fields }); }}>Subir campo</button>
      <button type="button" disabled={n === config.fields.length - 1} onClick={() => { const fields = [...config.fields]; [fields[n + 1], fields[n]] = [fields[n], fields[n + 1]]; patch({ fields }); }}>Descer campo</button>
      <button type="button" onClick={() => patch({ fields: config.fields.filter(v => v.id !== f.id) })}>Remover campo</button>
    </fieldset>)}
    <button type="button" disabled={config.fields.length >= 40} onClick={() => patch({ fields: [...config.fields, { id: crypto.randomUUID(), label: "Novo campo", type: "text", help: "", required: false, target: "", options: [] }] })}>Adicionar campo</button>
    <button className="primary" disabled={busy}>Salvar formulário e link</button>
    {url && <><label>Link público<input readOnly value={url} /></label><button type="button" onClick={() => act(() => navigator.clipboard.writeText(url), "Link copiado.")}>Copiar link</button></>}
    <button type="button" disabled={busy} onClick={() => act(() => save(true), "Link regenerado; respostas preservadas.")}>Regenerar link</button>
    <button type="button" onClick={() => act(async () => { await api(`/boards/${board.id}/form`, { method: "DELETE" }); setUrl(""); }, "Link revogado; respostas preservadas.")}>Revogar link</button>
    <button type="button" onClick={() => act(async () => { const result = await api<{ csv: string }>(`/boards/${board.id}/form?export=csv`); download("respostas.csv", result.csv, "text/csv;charset=utf-8"); })}>Exportar respostas CSV</button>
  </form></Modal>;
}
