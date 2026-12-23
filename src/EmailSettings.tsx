import { useEffect, useState } from "react";
import { useData } from "./data";
import { act } from "./ui";
import { defaultEmailPreferences, emailCategories, type EmailPreferences } from "../shared/email";
export function EmailSettings() {
  const { api, demo, member } = useData();
  const [preferences, setPreferences] = useState<EmailPreferences>(defaultEmailPreferences);
  const [configured, setConfigured] = useState(false), [loaded, setLoaded] = useState(demo), [busy, setBusy] = useState(false), [needsReview, setNeedsReview] = useState(0);
  useEffect(() => { if (!demo) act(async () => { const data = await api<any>("/email"); setPreferences(data.preferences); setConfigured(data.configured); setNeedsReview(data.needsReview ?? 0); setLoaded(true); }); }, [demo]);
  return <section aria-label="Preferências de e-mail"><h3>Notificações por e-mail</h3>
    <p>{demo ? "Demonstração: nenhum e-mail será enviado." : configured ? "E-mail configurado." : "E-mail aguarda configuração institucional do Resend e do domínio."}</p>
    {needsReview > 0 && <p role="status">Há {needsReview} envio(s) retido(s). A mesa precisa conferir os registros no Resend e no Worker antes de reenviar.</p>}
    <p>Somente avisos internos. Os itens do mesmo tipo são agrupados por 15 minutos. As preferências valem para esta conta.</p>
    <fieldset disabled={!loaded || busy}><legend>Tipos de aviso por e-mail</legend>{Object.entries(emailCategories).map(([key, label]) => <label className="check-label" key={key}><input type="checkbox" checked={preferences[key as keyof EmailPreferences]} onChange={e => setPreferences({ ...preferences, [key]: e.target.checked })} />{label}</label>)}</fieldset>
    <button disabled={demo || !loaded || busy} onClick={() => act(async () => { setBusy(true); try { await api("/email", { method: "PUT", body: JSON.stringify(preferences) }); } finally { setBusy(false); } }, "Preferências de e-mail salvas.")}>Salvar preferências de e-mail</button>
    {member?.role === "admin" && <button disabled={demo || !configured || busy} onClick={() => act(async () => { setBusy(true); try { await api("/email/test", { method: "POST", body: JSON.stringify({ operationId: crypto.randomUUID() }) }); } finally { setBusy(false); } }, "E-mail de teste enfileirado para a sua conta.")}>Enviar e-mail de teste</button>}
  </section>;
}
