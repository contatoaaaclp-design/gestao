import { useState } from "react";
import { useData } from "./data";
import { act } from "./ui";
type Account = { department: string; email: string; active: boolean; reconnectRequired: boolean; calendar: { connected: boolean; lastSync: string | null; error: string | null; nextAttemptAt: string | null }; drive: { connected: boolean; lastSync: string | null }; action: string };
export function IntegrationHealth() {
  const { api, member, demo } = useData();
  const [accounts, setAccounts] = useState<Account[]>(), [checkedAt, setCheckedAt] = useState(""), [busy, setBusy] = useState(false);
  if (member?.role !== "admin" || demo) return null;
  return <section className="integration-health"><h3>Contas institucionais</h3><p>Consulta os estados registrados no Farol. Não cria eventos nem testa o consentimento no Google.</p>
    <button className="secondary" disabled={busy} onClick={() => act(async () => { setBusy(true); try { const data = await api<{ accounts: Account[]; checkedAt: string }>("/integrations/health"); setAccounts(data.accounts); setCheckedAt(data.checkedAt); } finally { setBusy(false); } })}>{busy ? "Consultando…" : "Consultar as seis contas"}</button>
    {checkedAt && <p role="status">Consultado em {new Date(checkedAt).toLocaleString("pt-BR")}</p>}
    <div className="health-accounts">{accounts?.map(a => <article key={a.department}><h4>{a.department}</h4><p>{a.email}</p><p>Agenda: <strong>{a.calendar.connected ? "Conectada" : "Conectar"}</strong> · Drive: <strong>{a.drive.connected ? "Conectado" : "Conectar"}</strong></p>
      <p>Último envio à Agenda: {a.calendar.lastSync ? new Date(a.calendar.lastSync).toLocaleString("pt-BR") : "sem registro"}</p>{a.calendar.error && <p role="alert">{a.calendar.error}</p>}{a.calendar.nextAttemptAt && <p>Próxima tentativa: {new Date(a.calendar.nextAttemptAt).toLocaleString("pt-BR")}</p>}<p className="hint">{a.action}</p></article>)}</div>
  </section>;
}
