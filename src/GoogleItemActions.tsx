import { useState } from "react";
import type { Board, Item } from "../shared/model";
import { departmentAccounts } from "../shared/marine";
import { useData } from "./data";
import { act, Modal } from "./ui";

export function GoogleItemActions({ item, board, dirty = false }: { item: Item; board: Board; dirty?: boolean }) {
  const { member, api, demo } = useData();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [year, setYear] = useState("2027");
  const [consent, setConsent] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [operation, setOperation] = useState(crypto.randomUUID());
  const [message, setMessage] = useState("");
  const department = board.accessPolicy === "department" ? board.department : "Mesa";
  const owner = departmentAccounts.find(a => a.department === department);
  const allowed = member?.email.toLowerCase() === owner?.email;
  const disabled = busy || demo || dirty || !allowed;
  const base = `/boards/${board.id}/items/${item.id}/google`;
  async function run(work: () => Promise<unknown>, success: string) {
    setBusy(true); setMessage("");
    try { await work(); setMessage(success); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Confira a conexão Google."); throw error; }
    finally { setBusy(false); }
  }
  async function upload() {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024 || !file.size) throw Error("Escolha um arquivo de até 10 MB.");
    const content = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(",")[1]); reader.onerror = () => reject(Error("Não foi possível ler o arquivo.")); reader.readAsDataURL(file);
    });
    await api(base + "/drive", { method: "POST", body: JSON.stringify({ operationId: operation, name: file.name, type: file.type || "application/octet-stream", content }) });
    setFile(null); setOperation(crypto.randomUUID());
  }
  return <section className="settings-panel" aria-label="Google do item">
    <h3>Agenda e Drive</h3>
    <p>Conta responsável: {owner?.email ?? "não definida"}. Conecte esta conta em Configurações → Integrações.</p>
    {dirty && <p role="status">Salve as alterações do item antes de usar o Google.</p>}
    {item.googleCalendar?.error && <p role="alert">{item.googleCalendar.error}</p>}
    <p>A Agenda usa o prazo salvo como evento de dia inteiro. Ao vincular, alterações e exclusões serão sincronizadas pelo scanner existente. Nenhuma proposta de 2027 é enviada automaticamente.</p>
    <button className="secondary" disabled={disabled || (!item.due && !item.meetingDate)} onClick={() => act(() => run(() => api(base + "/calendar", { method: "POST" }), "Evento sincronizado na Agenda."))}>{item.googleCalendar?.enabled ? "Atualizar / tentar novamente na Agenda" : "Enviar à Agenda"}</button>
    {item.googleCalendar && <button className="secondary" disabled={disabled} onClick={() => act(() => run(() => api(base + "/calendar", { method: "DELETE" }), "Evento removido da Agenda e sincronização desligada."))}>Remover da Agenda</button>}
    {item.googleCalendar?.syncedAt && <p>Última sincronização: {new Date(item.googleCalendar.syncedAt).toLocaleString("pt-BR")}</p>}
    <label>Arquivo para o Drive (até 10 MB)<input type="file" disabled={disabled} onChange={e => { setFile(e.target.files?.[0] ?? null); setOperation(crypto.randomUUID()); }}/></label>
    <p>Salvo na pasta Farol criada pelo app, sem compartilhamento automático.</p>
    <button className="secondary" disabled={disabled || !file} onClick={() => act(() => run(upload, "Arquivo salvo no Drive."))}>Salvar arquivo no Drive</button>
    {(item.googleDrive ?? []).map(f => <p key={f.fileId}><a href={f.url} target="_blank" rel="noopener noreferrer">{f.name}</a></p>)}
    {member?.role === "admin" && member.department === "Mesa" && /atas/i.test(board.id + board.name) && <button className="secondary" disabled={disabled} onClick={() => { setConsent(false); setConfirm(true); setOperation(crypto.randomUUID()); }}>Exportar ata ao Drive</button>}
    {message && <p role="status">{message}</p>}
    {confirm && <Modal title="Confirmar ata no Drive" close={() => setConfirm(false)}><div className="modal-body">
      <p>Confira o título e o texto salvos nesta ata. Será criado um documento de texto (.txt) privado na conta da mesa.</p>
      <label>Gestão de destino<select value={year} onChange={e => { setYear(e.target.value); setConsent(false); setOperation(crypto.randomUUID()); }}><option value="2026">Gestão 2026</option><option value="2027">Gestão 2027</option></select></label>
      <label><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)}/>Confirmo gravar esta ata em Farol / Gestão {year} no Drive da mesa.</label>
      <button className="primary" disabled={!consent || busy} onClick={() => act(() => run(async () => { await api(base + "/minutes", { method: "POST", body: JSON.stringify({ operationId: operation, year, confirmed: true }) }); setConfirm(false); }, "Ata salva no Drive."))}>Confirmar exportação da ata</button>
    </div></Modal>}
  </section>;
}
