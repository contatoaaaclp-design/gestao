import { useEffect, useRef, useState } from "react";
import { Download, RefreshCw, Smartphone, WifiOff } from "lucide-react";
import { Modal, act } from "./ui";
import { useData } from "./data";
interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
const standalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  !!(navigator as Navigator & { standalone?: boolean }).standalone;
export function PwaInstallButton() {
  const [installed, setInstalled] = useState(standalone);
  useEffect(() => {
    const mode = window.matchMedia("(display-mode: standalone)");
    const refresh = () => setInstalled(standalone());
    const completed = () => setInstalled(true);
    mode.addEventListener("change", refresh);
    window.addEventListener("appinstalled", completed);
    return () => {
      mode.removeEventListener("change", refresh);
      window.removeEventListener("appinstalled", completed);
    };
  }, []);
  return installed ? null : (
    <button
      type="button"
      className="pwa-install"
      aria-label="Instalar aplicativo"
      title="Instalar aplicativo"
      onClick={() => window.dispatchEvent(new Event("gestao:install"))}
    >
      <Download size={17} />
      <span>Instalar aplicativo</span>
    </button>
  );
}
export function PwaControls() {
  const { member } = useData();
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null),
    [help, setHelp] = useState(false),
    [offline, setOffline] = useState(!navigator.onLine),
    [waiting, setWaiting] = useState<ServiceWorker | null>(null),
    [registrationError, setRegistrationError] = useState(false);
  const reloadRequested = useRef(false);
  const installRequest = useRef<() => Promise<void>>(async () => {});
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  useEffect(() => {
    let cancelled = false;
    let registration: ServiceWorkerRegistration | undefined;
    let installing: ServiceWorker | null = null;
    const requested = () => {
      void act(() => installRequest.current());
    };
    const offered = (event: Event) => {
      event.preventDefault();
      if (!ios) setPrompt(event as InstallPrompt);
    };
    const installedHandler = () => {
      setPrompt(null);
      setHelp(false);
    };
    const connectivity = () => setOffline(!navigator.onLine);
    const controllerChange = () => {
      if (reloadRequested.current) {
        reloadRequested.current = false;
        location.reload();
      }
    };
    const stateChange = () => {
      if (
        installing?.state === "installed" &&
        navigator.serviceWorker.controller &&
        registration?.waiting
      )
        setWaiting(registration.waiting);
    };
    const found = () => {
      installing = registration?.installing ?? null;
      installing?.addEventListener("statechange", stateChange);
    };
    const update = () => {
      if (registration && navigator.onLine)
        void registration.update().catch(() => {
          /* Retry on next focus or connection. */
        });
    };
    window.addEventListener("beforeinstallprompt", offered);
    window.addEventListener("appinstalled", installedHandler);
    window.addEventListener("online", connectivity);
    window.addEventListener("offline", connectivity);
    window.addEventListener("gestao:install", requested);
    if (
      import.meta.env.PROD &&
      "serviceWorker" in navigator &&
      window.isSecureContext
    ) {
      navigator.serviceWorker.addEventListener(
        "controllerchange",
        controllerChange,
      );
      void navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then((result) => {
          if (cancelled) return;
          registration = result;
          if (result.waiting) setWaiting(result.waiting);
          registration.addEventListener("updatefound", found);
          if (result.installing) found();
          window.addEventListener("focus", update);
          window.addEventListener("online", update);
        })
        .catch(() => {
          if (!cancelled) setRegistrationError(true);
        });
    }
    return () => {
      cancelled = true;
      window.removeEventListener("beforeinstallprompt", offered);
      window.removeEventListener("appinstalled", installedHandler);
      window.removeEventListener("online", connectivity);
      window.removeEventListener("offline", connectivity);
      window.removeEventListener("online", update);
      window.removeEventListener("focus", update);
      window.removeEventListener("gestao:install", requested);
      navigator.serviceWorker?.removeEventListener(
        "controllerchange",
        controllerChange,
      );
      registration?.removeEventListener("updatefound", found);
      installing?.removeEventListener("statechange", stateChange);
    };
  }, []);
  async function install() {
    if (!prompt) {
      setHelp(true);
      return;
    }
    const current = prompt;
    setPrompt(null);
    await current.prompt();
    await current.userChoice;
  }
  installRequest.current = install;
  return (
    <>
      <aside className="pwa-controls" aria-label="Aplicativo Farol">
        {offline && !member && (
          <div className="pwa-notice" role="status">
            <WifiOff size={18} />
            <span>
              Sem conexão. Quadros já abertos podem ser consultados em leitura.
              Reconecte-se para salvar alterações.
            </span>
          </div>
        )}
        {waiting && (
          <div className="pwa-notice pwa-update" role="status">
            <span>
              Uma nova versão está disponível.
              <small>Salve seu trabalho antes de atualizar.</small>
            </span>
            <button
              type="button"
              className="primary small"
              onClick={() => {
                if (waiting.state !== "installed") {
                  location.reload();
                  return;
                }
                reloadRequested.current = true;
                waiting.postMessage({ type: "SKIP_WAITING" });
              }}
            >
              <RefreshCw size={15} /> Atualizar aplicativo
            </button>
          </div>
        )}
      </aside>
      {help && (
        <Modal title="Instalar o Farol" close={() => setHelp(false)}>
          <div className="modal-body pwa-help">
            <Smartphone size={32} />
            <p>
              Use o Farol pela tela inicial do celular, com ícone próprio e
              abertura em uma janela de aplicativo.
            </p>
            {!window.isSecureContext ? (
              <p>Para instalar, abra o endereço do site publicado com HTTPS.</p>
            ) : registrationError ? (
              <p>
                Não foi possível preparar a instalação. Atualize a página e
                tente novamente.
              </p>
            ) : ios ? (
              <ol>
                <li>Abra este site no Safari do iPhone ou iPad.</li>
                <li>
                  Toque em <strong>Compartilhar</strong>.
                </li>
                <li>
                  Escolha <strong>Adicionar à Tela de Início</strong> e confirme
                  em <strong>Adicionar</strong>.
                </li>
              </ol>
            ) : (
              <ol>
                <li>Abra o menu do navegador.</li>
                <li>
                  Escolha <strong>Instalar aplicativo</strong> ou{" "}
                  <strong>Adicionar à tela inicial</strong>.
                </li>
                <li>Confirme a instalação do Farol.</li>
              </ol>
            )}
            <p>
              Quadros já abertos têm leitura offline. Edição e integrações precisam de internet.
            </p>
            {!import.meta.env.PROD && (
              <small>
                A instalação completa estará disponível na versão de produção
                publicada com HTTPS.
              </small>
            )}
            <button
              type="button"
              className="primary"
              onClick={() => setHelp(false)}
            >
              Entendi
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
