import { usePush } from "./DevicePush";
import { useData } from "./data";
import { useEffect, useState } from "react";
import { act } from "./ui";
export function PushSettings() {
  const push = usePush();
  const { demo, api } = useData();
  const [diagnostics, setDiagnostics] = useState<{ id: string; createdAt: string; state: string; lastResult: string | null; deliveries: { state: string; attempts: number; httpStatus: number | null }[] }[]>();
  useEffect(() => { push.refresh(); }, [push.refresh]);
  if (demo) return null;
  return <section className="push-settings" aria-labelledby="push-settings-title">
    <h2 id="push-settings-title">Notificações neste aparelho</h2>
    {!push.supported ? <p>Este navegador não oferece Web Push. No iPhone, instale o Farol na tela inicial e abra pelo ícone do app.</p> : <>
      <p><strong>{!push.ready ? "Verificando notificações…" : push.permission === "denied" ? "Bloqueado pelo navegador" : push.active ? "Ativo neste aparelho" : "Desativado"}</strong></p>
      <p>Receba avisos de propostas novas e prazos da sua diretoria. A caixa de entrada continua disponível. Até cinco aparelhos podem receber avisos por conta; desativar aqui preserva os demais.</p>
      {push.deviceCount !== undefined && <p>{push.deviceCount} aparelhos cadastrados.</p>}
      <fieldset disabled={!push.ready || push.busy}><legend>Tipos de aviso em todos os aparelhos</legend>
        <label><input type="checkbox" checked={push.preferences.proposals} onChange={e => act(() => push.savePreferences({ ...push.preferences, proposals: e.target.checked }), "Preferências salvas.")} />Propostas</label>
        <label><input type="checkbox" checked={push.preferences.deadlines} onChange={e => act(() => push.savePreferences({ ...push.preferences, deadlines: e.target.checked }), "Preferências salvas.")} />Prazos e outros avisos</label>
      </fieldset>
      {push.permission === "denied" ? <p>Para liberar, abra as configurações do navegador ou do app, permita notificações para o Farol e reabra o aplicativo.</p> : <>
        {push.ready && !push.enabled && !push.active && <p>A ativação aguarda a configuração institucional do serviço.</p>}
        <button type="button" className="secondary" disabled={push.busy || !push.ready || (!push.enabled && !push.active)} onClick={() => void (push.active ? push.deactivate() : push.activate())}>
          {push.active ? "Desativar notificações" : "Ativar notificações"}
        </button>
      </>}
    </>}
    <details><summary>Diagnóstico de entrega</summary><p>Últimos 20 avisos da sua conta com acesso atual. Aceite pelo provedor não comprova exibição no aparelho.</p><button className="secondary" onClick={() => act(async () => setDiagnostics((await api<{ items: NonNullable<typeof diagnostics> }>("/push/diagnostics")).items))}>Consultar entregas recentes</button>
      {diagnostics?.map(d => <p key={d.id}>{new Date(d.createdAt).toLocaleString("pt-BR")} · {d.state} {d.lastResult ? `· ${d.lastResult}` : ""}{d.deliveries.length ? ` · ${d.deliveries.filter(v => v.state === "done").length}/${d.deliveries.length} aparelhos processados` : ""}</p>)}{diagnostics && !diagnostics.length && <p>Sem avisos nesta página.</p>}
    </details>
  </section>;
}
