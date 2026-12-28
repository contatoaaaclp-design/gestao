import { usePush } from "./DevicePush";
import { useData } from "./data";
import { useEffect } from "react";
export function PushSettings() {
  const push = usePush();
  const { demo } = useData();
  useEffect(() => { push.refresh(); }, [push.refresh]);
  if (demo) return null;
  return <section className="push-settings" aria-labelledby="push-settings-title">
    <h2 id="push-settings-title">Notificações neste aparelho</h2>
    {!push.supported ? <p>Este navegador não oferece Web Push. No iPhone, instale o Farol na tela inicial e abra pelo ícone do app.</p> : <>
      <p><strong>{!push.ready ? "Verificando notificações…" : push.permission === "denied" ? "Bloqueado pelo navegador" : push.active ? "Ativo neste aparelho" : "Desativado"}</strong></p>
      <p>Receba avisos de propostas novas e prazos da sua diretoria. A caixa de entrada continua disponível. O envio funciona em um aparelho por conta; ativar aqui substitui o aparelho anterior.</p>
      {push.permission === "denied" ? <p>Para liberar, abra as configurações do navegador ou do app, permita notificações para o Farol e reabra o aplicativo.</p> : <>
        {push.ready && !push.enabled && !push.active && <p>A ativação aguarda a configuração institucional do serviço.</p>}
        <button type="button" className="secondary" disabled={push.busy || !push.ready || (!push.enabled && !push.active)} onClick={() => void (push.active ? push.deactivate() : push.activate())}>
          {push.active ? "Desativar notificações" : "Ativar notificações"}
        </button>
      </>}
    </>}
  </section>;
}
