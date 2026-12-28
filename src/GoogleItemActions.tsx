import { useState } from "react";
import { canEditItem, type Board, type Item } from "../shared/model";
import { calendarDepartment } from "../shared/calendar";
import { departmentAccounts } from "../shared/marine";
import { useData } from "./data";
import { act, Modal } from "./ui";

export function GoogleItemActions({ item, board, dirty = false }: { item: Item; board: Board; dirty?: boolean }) {
  const { state, member, api, demo } = useData();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [year, setYear] = useState("2027");
  const [format, setFormat] = useState("pdf");
  const [consent, setConsent] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [operation, setOperation] = useState(crypto.randomUUID());
  const [message, setMessage] = useState("");
  const department = board.accessPolicy === "department" ? board.department : "Mesa";
  const owner = departmentAccounts.find(a => a.department === department);
  const allowed = member?.email.toLowerCase() === owner?.email;
  const disabled = busy || demo || dirty || !allowed;
  const calendarDisabled = busy || demo || dirty || !member || !canEditItem(board, item, member);
  const intendedDepartment = calendarDepartment(board, item, state.members.find(m => m.id === item.owner)?.department);
  const calendar = item.googleCalendar;
  const batchItems = state.items.filter(i => i.boardId === board.id && !i.deleted && !i.archived && !i.managedRecord && i.status !== "Feito" && (i.due || i.meetingDate) && (!i.googleCalendar || i.googleCalendar.error) && member && canEditItem(board, i, member)).slice(0, 20);
  const base = `/boards/${board.id}/items/${item.id}/google`;
  async function run(work: () => Promise<unknown>, success: string) {
    setBusy(true); setMessage("");
    try { await work(); if (success) setMessage(success); }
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
  return <section className="settings-panel" aria-label="Google do item"><details open>
    <summary><h3 style={{ display: "inline" }}>Agenda e Drive</h3> <span className={"sync-chip" + (calendar?.error ? " error" : "")}>{calendar?.error ? "Precisa de atenção" : calendar?.syncState === "synced" ? "Sincronizado" : calendar?.enabled ? "Pendente" : "Sem vínculo"}</span></summary>
    <p>Agenda de destino: {intendedDepartment}. {calendar?.actualDepartment ? `Evento na Agenda: ${calendar.actualDepartment}.` : "Ainda não enviada à Agenda."}</p>
    <p>Drive: {department}. Conecte a conta correspondente em Configurações → Integrações.</p>
    {dirty && <p role="status">Salve as alterações do item antes de usar o Google.</p>}
    {item.googleCalendar?.error && <p role="alert">{item.googleCalendar.error}</p>}
    {calendar?.fallbackReason && <p role="status">{calendar.fallbackReason}</p>}
    {calendar?.syncState === "pending" || calendar?.syncState === "syncing" ? <p role="status">Envio à Agenda pendente.</p> : null}
    {calendar?.nextAttemptAt && <p>Próxima verificação a partir de {new Date(calendar.nextAttemptAt).toLocaleString("pt-BR")}.</p>}
    <p>Propostas confirmadas com prazo são enviadas à Agenda. A mudança de diretoria migra o evento; a Agenda da mesa é usada quando a conexão da diretoria está indisponível. Horários salvos definem início e fim; sem horários, o prazo vira dia inteiro.</p>
    <button className="secondary" disabled={calendarDisabled || (!item.due && !item.meetingDate && !item.eventStartAt)} onClick={() => act(() => run(async () => {
      const result = await api<NonNullable<Item["googleCalendar"]>>(base + "/calendar", { method: "POST" });
      setMessage(result.fallbackReason || `Evento sincronizado na Agenda de ${result.actualDepartment ?? intendedDepartment}.`);
    }, ""))}>{item.googleCalendar?.enabled ? "Atualizar / tentar novamente na Agenda" : "Enviar à Agenda"}</button>
    {item.googleCalendar && <button className="secondary" disabled={calendarDisabled} onClick={() => act(() => run(() => api(base + "/calendar", { method: "DELETE" }), "Evento removido da Agenda e sincronização desligada."))}>Remover da Agenda</button>}
    <button className="secondary" disabled={calendarDisabled || !batchItems.length} onClick={() => act(() => run(() => api(`/boards/${board.id}/google/calendar/batch`, { method: "POST", body: JSON.stringify({ itemIds: batchItems.map(i => i.id) }) }), "Envio das demandas enfileirado. Confira o estado em cada item."))}>Enviar demandas antigas à Agenda ({batchItems.length})</button>
    {item.googleCalendar?.syncedAt && <p>Última sincronização: {new Date(item.googleCalendar.syncedAt).toLocaleString("pt-BR")}</p>}
    <label>Arquivo para o Drive (até 10 MB)<input type="file" disabled={disabled} onChange={e => { setFile(e.target.files?.[0] ?? null); setOperation(crypto.randomUUID()); }}/></label>
    <p>Salvo na pasta Farol criada pelo app, sem compartilhamento automático.</p>
    <button className="secondary" disabled={disabled || !file} onClick={() => act(() => run(upload, "Arquivo salvo no Drive."))}>Salvar arquivo no Drive</button>
    {(item.googleDrive ?? []).map(f => <p key={f.fileId}><a href={f.url} target="_blank" rel="noopener noreferrer">{f.name}</a></p>)}
    {member?.role === "admin" && member.department === "Mesa" && /atas/i.test(board.id + board.name) && <button className="secondary" disabled={disabled} onClick={() => { setConsent(false); setConfirm(true); setOperation(crypto.randomUUID()); }}>Exportar ata ao Drive</button>}
    {message && <p role="status">{message}</p>}
    {confirm && <Modal title="Confirmar ata no Drive" close={() => setConfirm(false)}><div className="modal-body">
      <p>Confira o título e o texto salvos nesta ata. O arquivo será privado na conta da mesa.</p>
      <label>Formato<select value={format} onChange={e => { setFormat(e.target.value); setConsent(false); setOperation(crypto.randomUUID()); }}><option value="pdf">PDF institucional</option><option value="txt">Texto (.txt)</option></select></label>
      <label>Gestão de destino<select value={year} onChange={e => { setYear(e.target.value); setConsent(false); setOperation(crypto.randomUUID()); }}><option value="2026">Gestão 2026</option><option value="2027">Gestão 2027</option></select></label>
      <label><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)}/>Confirmo gravar esta ata em Farol / Gestão {year} no Drive da mesa.</label>
      <button className="primary" disabled={!consent || busy} onClick={() => act(() => run(async () => { await api(base + "/minutes", { method: "POST", body: JSON.stringify({ operationId: operation, year, format, confirmed: true }) }); setConfirm(false); }, "Ata salva no Drive."))}>Confirmar exportação da ata</button>
    </div></Modal>}
  </details></section>;
}
