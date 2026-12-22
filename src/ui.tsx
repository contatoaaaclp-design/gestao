import { useEffect, useRef, useState, type ReactNode } from "react";
import { X, Check, AlertCircle } from "lucide-react";
export const emit = (text: string, error = false) =>
  window.dispatchEvent(
    new CustomEvent("gestao:toast", { detail: { text, error } }),
  );
export async function act(task: () => Promise<unknown>, message?: string) {
  try {
    await task();
    if (message) emit(message);
  } catch (e) {
    emit(
      e instanceof Error ? e.message : "Não foi possível concluir a operação.",
      true,
    );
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
  returnFocus,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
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
      className="overlay"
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
