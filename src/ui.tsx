import { useEffect, useRef, useState, type ReactNode, type SyntheticEvent } from "react";
import { X, Check, AlertCircle } from "lucide-react";
import { recordPerformance } from "./performance";

let actionControl: HTMLElement | null = null;
const pendingControls = new WeakMap<HTMLElement, { count: number; busy: string | null; disabled: string | null }>();

// Capture the initiating control in the same event turn, including keyboard
// activation and form submission. Effects/background work never inherit it.
export function ActionFeedback({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState(0);
  const clear = () => { actionControl = null; };
  const capture = (event: SyntheticEvent) => {
    const native = event.nativeEvent;
    const target = native instanceof SubmitEvent ? native.submitter : event.target;
    const control = target instanceof Element ? target.closest<HTMLElement>("button,input,select,textarea") : null;
    if (control && pendingControls.has(control)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    actionControl = control;
  };
  useEffect(() => {
    const update = (event: Event) => setPending(n => Math.max(0, n + (event as CustomEvent<number>).detail));
    window.addEventListener("farol:pending", update);
    return () => {
      window.removeEventListener("farol:pending", update);
      actionControl = null;
    };
  }, []);
  return <div style={{ display: "contents" }} onClickCapture={capture} onClick={clear} onChangeCapture={capture} onChange={clear} onBlurCapture={capture} onBlur={clear} onSubmitCapture={capture} onSubmit={clear}>
    {children}
    {pending > 0 && <div className="action-progress" role="status">Salvando…</div>}
  </div>;
}
let toastRevision = 0;
export const emit = (text: string, error = false) => {
  toastRevision++;
  window.dispatchEvent(
    new CustomEvent("gestao:toast", { detail: { text, error } }),
  );
};
export async function act(task: () => Promise<unknown>, message?: string) {
  const control = actionControl;
  // Lock both decisions while a proposal is being reviewed.
  const controls = control ? [...(control.closest(".proposal")?.querySelectorAll<HTMLElement>("button") ?? [control])] : [];
  const started = performance.now();
  const previousToast = toastRevision;
  for (const element of controls) {
    const pending = pendingControls.get(element);
    if (pending) pending.count++;
    else pendingControls.set(element, { count: 1, busy: element.getAttribute("aria-busy"), disabled: element.getAttribute("aria-disabled") });
    element.setAttribute("aria-busy", "true");
    element.setAttribute("aria-disabled", "true");
  }
  if (control) {
    window.dispatchEvent(new CustomEvent("farol:pending", { detail: 1 }));
    requestAnimationFrame(() => recordPerformance("action:feedback-frame", started));
  }
  try {
    await task();
    if (controls.every(element => pendingControls.get(element)?.count === 1) && (message || (control && toastRevision === previousToast))) emit(message ?? "Operação concluída.");
  } catch (e) {
    emit(
      e instanceof Error ? e.message : "Não foi possível concluir a operação.",
      true,
    );
  } finally {
    for (const element of controls) {
      const pending = pendingControls.get(element)!;
      if (--pending.count > 0) continue;
      pendingControls.delete(element);
      if (pending.busy === null) element.removeAttribute("aria-busy"); else element.setAttribute("aria-busy", pending.busy);
      if (pending.disabled === null) element.removeAttribute("aria-disabled"); else element.setAttribute("aria-disabled", pending.disabled);
    }
    if (control) {
      window.dispatchEvent(new CustomEvent("farol:pending", { detail: -1 }));
      recordPerformance("action:settled", started);
    }
  }
}
export function Toast() {
  const [value, setValue] = useState<{ text: string; error: boolean } | null>(
    null,
  );
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const listener = (event: Event) => {
      setValue((event as CustomEvent).detail);
      clearTimeout(timer);
      timer = setTimeout(() => setValue(null), 6000);
    };
    window.addEventListener("gestao:toast", listener);
    return () => {
      window.removeEventListener("gestao:toast", listener);
      clearTimeout(timer);
    };
  }, []);
  return value ? (
    <div className={"toast " + (value.error ? "error" : "")} role="status">
      {value.error ? <AlertCircle size={18} /> : <Check size={18} />}{" "}
      {value.text}
      <button aria-label="Fechar mensagem" onClick={() => setValue(null)}>
        <X size={16} />
      </button>
    </div>
  ) : null;
}
export function Modal({
  title,
  children,
  close,
  wide = false,
  side = false,
  returnFocus,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
  side?: boolean;
  returnFocus?: HTMLElement | null;
}) {
  const dialogRef = useRef<HTMLElement>(null);
  const priorFocusRef = useRef(
    returnFocus ?? (document.activeElement as HTMLElement | null),
  );
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (
        e.key === "Escape" &&
        dialogs[dialogs.length - 1] === dialogRef.current
      )
        closeRef.current();
    };
    window.addEventListener("keydown", listener);
    const prior = priorFocusRef.current;
    const dialog = dialogRef.current;
    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button,input,select,textarea,a[href],[tabindex="0"]',
        ) ?? [],
      ).filter((x) => !x.hasAttribute("disabled"));
    if (!dialog?.contains(document.activeElement)) focusable()[0]?.focus();
    const trap = (e: KeyboardEvent) => {
      if (
        e.key !== "Tab" ||
        (e.target as HTMLElement).closest('[role="dialog"]') !== dialog
      )
        return;
      const fields = focusable();
      const first = fields[0],
        last = fields.at(-1);
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    dialog?.addEventListener("keydown", trap);
    return () => {
      window.removeEventListener("keydown", listener);
      dialog?.removeEventListener("keydown", trap);
      if (prior?.isConnected) prior.focus();
    };
  }, []);
  return (
    <div
      className={"overlay" + (side ? " side-overlay" : "")}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section
        ref={dialogRef}
        className={"modal " + (wide ? "wide" : "")}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          <h2>{title}</h2>
          <button className="icon" onClick={close} aria-label="Fechar janela">
            <X size={20} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
export function Empty({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-mark">✦</div>
      <h3>{title}</h3>
      <p>{children ?? "Tudo pronto para seu próximo passo."}</p>
    </div>
  );
}
export function Avatar({ name, size = 28 }: { name: string; size?: number }) {
  const colors = ["#6b5cdb", "#a95844", "#1b7c72", "#3c70b7"];
  const n = Array.from(name).reduce((a, c) => a + c.charCodeAt(0), 0);
  return (
    <span
      className="avatar"
      style={{
        background: colors[n % colors.length],
        width: size,
        height: size,
      }}
      title={name}
    >
      {name
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase() || "?"}
    </span>
  );
}
export const dateLabel = (value: string) =>
  value
    ? new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "short",
        timeZone: "America/Sao_Paulo",
      }).format(new Date(value + "T12:00:00Z"))
    : "Sem prazo";
export const money = (n: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    n,
  );
export function download(name: string, text: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
