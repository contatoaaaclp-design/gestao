import { useState } from "react";
import type { Proposal } from "../shared/model";
import { statuses } from "../shared/model";
import { useData } from "./data";
import { act, Modal } from "./ui";

export function ProposalEditor({ proposal, close }: { proposal: Proposal; close: () => void }) {
  const { state, api } = useData();
  const original = state.items.find(item => item.id === proposal.itemId && item.boardId === proposal.boardId);
  const [due, setDue] = useState(String(proposal.payload.due ?? original?.due ?? ""));
  const [owner, setOwner] = useState(String(proposal.payload.owner ?? original?.owner ?? ""));
  const [status, setStatus] = useState(String(proposal.payload.status ?? original?.status ?? "Não iniciado"));
  const [changed, setChanged] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  return <Modal title="Editar proposta pendente" close={close}>
    <form onSubmit={e => { e.preventDefault(); act(async () => {
      setSaving(true);
      try {
        await api(`/proposals/${proposal.id}`, { method: "PATCH", headers: { "If-Match": proposal.updatedAt ?? proposal.createdAt },
          body: JSON.stringify({ payload: Object.fromEntries(Object.entries({ due, owner, status }).filter(([key]) => changed[key])) }) });
        close();
      } finally { setSaving(false); }
    }, "Proposta atualizada. A confirmação continua pendente."); }}>
      <label>Prazo <input type="date" value={due} onChange={e => { setDue(e.target.value); setChanged(old => ({ ...old, due: true })); }} /></label>
      <p>{due ? "Prazo definido" : "Prazo a definir"}</p>
      <label>Responsável <select value={owner} onChange={e => { setOwner(e.target.value); setChanged(old => ({ ...old, owner: true })); }}>
        <option value="">Sem responsável</option>
        {state.members.filter(m => m.active && (!proposal.department || m.department === proposal.department)).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select></label>
      <label>Status <select value={status} onChange={e => { setStatus(e.target.value); setChanged(old => ({ ...old, status: true })); }}>{statuses.map(value => <option key={value}>{value}</option>)}</select></label>
      <button className="primary" disabled={saving || !Object.keys(changed).length}>{saving ? "Salvando…" : "Salvar proposta"}</button>
    </form>
  </Modal>;
}
