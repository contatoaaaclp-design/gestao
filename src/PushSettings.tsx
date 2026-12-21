import { useEffect, useState } from "react";
import { useData } from "./data";
import { act } from "./ui";
export function PushSettings() {
  const { api, demo } = useData();
  const [config, setConfig] = useState<{
      enabled: boolean;
      publicKey: string;
    }>(),
    [active, setActive] = useState(false);
  const supported =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
  useEffect(() => {
    if (!demo && supported)
      act(async () => {
        setConfig(await api("/push"));
        const registration = await navigator.serviceWorker.ready;
        setActive(!!(await registration.pushManager.getSubscription()));
      });
  }, [demo]);
  if (demo) return null;
  return (
    <section>
      <h3>Notificações no dispositivo</h3>
      <p>
        As notificações internas ficam disponíveis na caixa de entrada. Web Push
        é opcional e funciona em um dispositivo por conta.
      </p>
      {!supported ? (
        <p>
          Este navegador não oferece Web Push. No iPhone, instale o app na tela
          inicial.
        </p>
      ) : (
        <>
          {!config?.enabled && (
            <p>
              A ativação aguarda a configuração das chaves institucionais no
              servidor.
            </p>
          )}
          <button
            className="secondary"
            disabled={!config?.enabled && !active}
            onClick={() =>
              act(async () => {
                const registration = await navigator.serviceWorker.ready;
                if (active) {
                  await api("/push", { method: "DELETE" });
                  await (
                    await registration.pushManager.getSubscription()
                  )?.unsubscribe();
                  setActive(false);
                  return;
                }
                if ((await Notification.requestPermission()) !== "granted")
                  throw Error(
                    "Permissão de notificação não concedida. A caixa de entrada continua disponível.",
                  );
                const raw = atob(
                  config!.publicKey.replaceAll("-", "+").replaceAll("_", "/"),
                );
                const key = Uint8Array.from(raw, (char) => char.charCodeAt(0));
                const subscription =
                  (await registration.pushManager.getSubscription()) ??
                  (await registration.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: key,
                  }));
                await api("/push", {
                  method: "POST",
                  body: JSON.stringify(subscription.toJSON()),
                });
                setActive(true);
              })
            }
          >
            {active
              ? "Desativar Web Push"
              : "Ativar Web Push neste dispositivo"}
          </button>
        </>
      )}
    </section>
  );
}
