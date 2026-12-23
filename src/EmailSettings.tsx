import { useEffect, useState } from "react";
import { useData } from "./data";
import { act } from "./ui";
import { defaultEmailPreferences, emailCategories, type EmailPreferences } from "../shared/email";
export type EmailSettingsStatus = "loading" | "ready" | "error";
export const emailStatusMessage = (demo: boolean, status: EmailSettingsStatus, configured: boolean) =>
  demo
    ? "Demonstração: nenhum e-mail será enviado."
    : status === "loading"
      ? "Verificando configuração…"
      : status === "error"
        ? "Não foi possível verificar a configuração de e-mail agora."
        : configured
          ? "E-mail configurado."
          : "E-mail aguarda configuração institucional do Resend e do domínio.";
export function EmailSettings() {
  const { api, demo, member } = useData();
  const [preferences, setPreferences] = useState<EmailPreferences>(defaultEmailPreferences);
  const [configured, setConfigured] = useState(false), [status, setStatus] = useState<EmailSettingsStatus>(demo ? "ready" : "loading"), [busy, setBusy] = useState(false), [needsReview, setNeedsReview] = useState(0);
  useEffect(() => {
    if (demo) return;
    let active = true;
    setStatus("loading");
    act(async () => {
      try {
        const data = await api<any>("/email");
        if (!active) return;
        setPreferences(data.preferences);
        setConfigured(Boolean(data.configured));
        setNeedsReview(data.needsReview ?? 0);
        setStatus("ready");
      } catch (error) {
        if (active) setStatus("error");
        throw error;
      }
    });
    return () => { active = false; };
  }, [demo]);
  const loaded = status === "ready";
  const statusText = emailStatusMessage(demo, status, configured);
  return <section aria-label="Preferências de e-mail"><h3>Notificações por e-mail</h3>
    <p role={status === "loading" ? "status" : undefined}>{statusText}</p>
    {needsReview > 0 && <p role="status">Há {needsReview} envio(s) retido(s). A mesa precisa conferir os registros no Resend e no Worker antes de reenviar.</p>}
    <p>Somente avisos internos. Os itens do mesmo tipo são agrupados por 15 minutos. As preferências valem para esta conta.</p>
    <fieldset disabled={!loaded || busy}><legend>Tipos de aviso por e-mail</legend>{Object.entries(emailCategories).map(([key, label]) => <label className="check-label" key={key}><input type="checkbox" checked={preferences[key as keyof EmailPreferences]} onChange={e => setPreferences({ ...preferences, [key]: e.target.checked })} />{label}</label>)}</fieldset>
    <button disabled={demo || !loaded || busy} onClick={() => act(async () => { setBusy(true); try { await api("/email", { method: "PUT", body: JSON.stringify(preferences) }); } finally { setBusy(false); } }, "Preferências de e-mail salvas.")}>Salvar preferências de e-mail</button>
    {member?.role === "admin" && <button disabled={demo || !loaded || !configured || busy} onClick={() => act(async () => { setBusy(true); try { await api("/email/test", { method: "POST", body: JSON.stringify({ operationId: crypto.randomUUID() }) }); } finally { setBusy(false); } }, "E-mail de teste enfileirado para a sua conta.")}>Enviar e-mail de teste</button>}
  </section>;
}
