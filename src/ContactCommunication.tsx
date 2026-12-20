import { useState } from "react";
import { useData } from "./data";
import { act, Modal } from "./ui";
export function ContactCommunication({
  email,
  name,
}: {
  email: string;
  name: string;
}) {
  const { api, demo } = useData();
  const [messages, setMessages] = useState<any[]>([]),
    [subject, setSubject] = useState(""),
    [body, setBody] = useState(""),
    [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false);
  return (
    <div className="google-actions">
      <h3>Comunicação com {name}</h3>
      <p className="hint">
        E-mails da sua conta Google associados ao endereço deste contato:{" "}
        {email ||
          "adicione uma coluna com ID email ou preencha o campo E-mail do contato acima."}
      </p>
      <button
        className="secondary"
        disabled={demo || !email || busy}
        onClick={() =>
          act(async () => {
            setBusy(true);
            try {
              const r = await api<{ messages: any[] }>(
                `/integrations/google/activity?email=${encodeURIComponent(email)}`,
              );
              setMessages(r.messages);
            } finally {
              setBusy(false);
            }
          })
        }
      >
        {busy ? "Consultando…" : "Consultar conversas do contato"}
      </button>
      <div className="activity-preview">
        {messages.map((m) => (
          <article key={m.id}>
            <strong>{m.subject}</strong>
            <p>{m.from}</p>
            <small>{m.snippet}</small>
          </article>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setConfirm(true);
        }}
      >
        <label>
          Assunto
          <input
            required
            maxLength={200}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
        </label>
        <label>
          Mensagem
          <textarea
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        <button className="primary" disabled={demo || !email}>
          Revisar e-mail para o contato
        </button>
      </form>
      {confirm && (
        <Modal
          title="Confirmar e-mail para o contato"
          close={() => setConfirm(false)}
        >
          <div className="modal-body">
            <p>
              Para: <strong>{email}</strong>
            </p>
            <h3>{subject}</h3>
            <pre>{body}</pre>
            <button
              className="primary"
              onClick={() =>
                act(async () => {
                  await api("/integrations/google/send", {
                    method: "POST",
                    body: JSON.stringify({
                      to: email,
                      subject,
                      body,
                      confirmed: true,
                    }),
                  });
                  setConfirm(false);
                  setBody("");
                }, "E-mail enviado ao contato.")
              }
            >
              Confirmar envio
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
