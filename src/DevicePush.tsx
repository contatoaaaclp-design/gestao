import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Bell } from "lucide-react";
import { useData } from "./data";
import { claimPushInvitation } from "./push-invitation";

type PushConfig = { enabled: boolean; publicKey: string; registeredEndpoint: string; deviceCount?: number; preferences?: { proposals: boolean; deadlines: boolean } };
function currentDevice() { try { const key = "farol-push-device-v1"; let value = localStorage.getItem(key); if (!value || !/^[\w-]{1,80}$/.test(value)) { value = crypto.randomUUID(); localStorage.setItem(key, value); } return value; } catch { return ""; } }
function useDevicePush() {
  const { api, demo } = useData();
  const [deviceId] = useState(currentDevice);
  const deviceHeaders: Record<string, string> = deviceId ? { "X-Farol-Device": deviceId } : {};
  const supported = !demo && window.isSecureContext && "serviceWorker" in navigator &&
    "PushManager" in window && "Notification" in window;
  const [config, setConfig] = useState<PushConfig>();
  const [permission, setPermission] = useState<NotificationPermission>(supported ? Notification.permission : "default");
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [invitation, setInvitation] = useState(false);
  const registration = useRef<ServiceWorkerRegistration | null>(null);
  const locked = useRef(false);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => {
    if (!locked.current) setRevision(value => value + 1);
  }, []);

  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    setReady(false);
    setActive(false);
    void (async () => {
      try {
        const [settings, worker] = await Promise.all([
          api<PushConfig>("/push", { headers: deviceHeaders }), navigator.serviceWorker.ready,
        ]);
        const subscription = await worker.pushManager.getSubscription();
        if (cancelled) return;
        registration.current = worker;
        setConfig(settings);
        setError("");
        setPermission(Notification.permission);
        setActive(Notification.permission === "granted" && !!subscription && settings.registeredEndpoint === subscription.endpoint);
        setReady(true);
      } catch {
        if (!cancelled) {
          setReady(true);
          setError("Não foi possível consultar as notificações. Reabra o app com conexão para tentar novamente.");
        }
      }
    })();
    const refreshPermission = () => {
      setPermission(Notification.permission);
      // A permission dialog may refocus the app while activation is in flight.
      if (!locked.current) refresh();
    };
    window.addEventListener("focus", refreshPermission);
    return () => { cancelled = true; window.removeEventListener("focus", refreshPermission); };
  }, [supported, revision, refresh]);

  useEffect(() => {
    if (ready && config?.enabled && permission === "default" && !active && registration.current) {
      try { if (claimPushInvitation(localStorage, sessionStorage)) setInvitation(true); }
      catch { /* Storage blocked: keep manual activation only. */ }
    }
  }, [ready, config, permission, active]);

  async function activate() {
    if (locked.current || !registration.current || !config?.enabled) return;
    locked.current = true;
    setBusy(true); setError(""); setMessage("");
    try {
      // Native permission must follow the click, before any unrelated await.
      const decision = Notification.permission === "default"
        ? await Notification.requestPermission() : Notification.permission;
      setPermission(decision);
      if (decision !== "granted") {
        setInvitation(false);
        setMessage("A caixa de entrada continua disponível. Você pode ativar as notificações em Configurações.");
        return;
      }
      const raw = atob(config.publicKey.replaceAll("-", "+").replaceAll("_", "/"));
      const key = Uint8Array.from(raw, char => char.charCodeAt(0));
      let subscription = await registration.current.pushManager.getSubscription();
      // A local endpoint missing from the server may have been removed after
      // 404/410. Renew it on this explicit activation instead of restoring it.
      if (subscription && config.registeredEndpoint !== subscription.endpoint) {
        await subscription.unsubscribe();
        subscription = null;
      }
      subscription ??= await registration.current.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      await api("/push", { method: "POST", headers: deviceHeaders, body: JSON.stringify(subscription.toJSON()) });
      setActive(true); setInvitation(false);
      setMessage("Notificações ativas neste aparelho.");
    } catch {
      setError("Não foi possível ativar as notificações neste aparelho. Confira a conexão e tente novamente em Configurações.");
    } finally { locked.current = false; setBusy(false); }
  }

  async function deactivate() {
    if (locked.current || !registration.current) return;
    locked.current = true; setBusy(true); setError(""); setMessage("");
    try {
      await api("/push", { method: "DELETE", headers: deviceHeaders });
      setActive(false); setInvitation(false);
      await (await registration.current.pushManager.getSubscription())?.unsubscribe();
      setMessage("Notificações desativadas neste aparelho.");
    } catch {
      setError("Não foi possível concluir a desativação. Confira a conexão e tente novamente.");
    } finally { locked.current = false; setBusy(false); }
  }
  return { supported, ready, enabled: !!config?.enabled, permission,
    active: active && permission === "granted", busy, error, message, invitation,
    activate, deactivate, refresh, deviceCount: config?.deviceCount,
    preferences: config?.preferences ?? { proposals: true, deadlines: true },
    async savePreferences(preferences: { proposals: boolean; deadlines: boolean }) {
      await api("/push", { method: "PATCH", headers: deviceHeaders, body: JSON.stringify(preferences) });
      setConfig(value => value ? { ...value, preferences } : value);
    },
    dismiss: () => setInvitation(false) };
}
const PushContext = createContext<ReturnType<typeof useDevicePush> | null>(null);
export function DevicePushProvider({ children }: { children: ReactNode }) {
  const push = useDevicePush();
  return <PushContext.Provider value={push}>{children}</PushContext.Provider>;
}
export function usePush() {
  const push = useContext(PushContext);
  if (!push) throw Error("Notificações fora do espaço autenticado.");
  return push;
}
export function PushInvitation() {
  const push = usePush();
  if (!push.supported) return null;
  return <>
    {push.invitation && push.permission === "default" && !push.active && (
      <section className="push-invitation" aria-labelledby="push-invitation-title">
        <Bell aria-hidden="true" size={26} />
        <div>
          <h2 id="push-invitation-title">Os avisos do Farol, perto de você</h2>
          <p>Receba avisos de propostas novas e prazos da sua diretoria neste aparelho.</p>
          <div className="push-actions">
            <button type="button" className="primary" disabled={push.busy} onClick={() => void push.activate()}>Ativar notificações</button>
            <button type="button" className="secondary" disabled={push.busy} onClick={push.dismiss}>Agora não</button>
          </div>
        </div>
      </section>
    )}
    {push.message && <p className="push-feedback" role="status">{push.message}</p>}
    {push.error && <p className="push-feedback" role="alert">{push.error}</p>}
  </>;
}
