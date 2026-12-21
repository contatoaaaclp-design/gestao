import { useEffect, useState } from "react";
import { useData } from "./data";
import { act } from "./ui";
import { departmentAccounts } from "../shared/marine";
const steps = [
  "Gerar backup completo",
  "Revogar todos os tokens Muse",
  "Suspender contas da gestão que sai",
  "Convidar a nova mesa e diretorias",
  "Arquivar os quadros em modo de leitura",
  "Clonar estrutura para o novo ano",
];
export function HandoverSettings() {
  const { api, member, state, demo } = useData();
  const [year, setYear] = useState(2027),
    [plan, setPlan] = useState<any>(null),
    [outgoingIds, setOutgoing] = useState<string[]>([]),
    [copyOpen, setCopyOpen] = useState(false),
    [busy, setBusy] = useState(false);
  const [invitations, setInvitations] = useState(
    departmentAccounts.map((a) => ({
      email: a.email as string,
      name: a.department as string,
      department: a.department,
      role: a.role,
    })),
  );
  async function load() {
    if (!demo) setPlan(await api(`/handover/${year}`));
  }
  useEffect(() => {
    act(load);
  }, [year, demo]);
  if (
    demo ||
    member?.role !== "admin" ||
    (member.department && member.department !== "Mesa")
  )
    return null;
  return (
    <section className="settings-panel">
      <h2>Troca de gestão</h2>
      <label>
        Ano que termina
        <input
          type="number"
          min="2027"
          max="2100"
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
        />
      </label>
      <button className="secondary" onClick={() => act(load)}>
        Retomar checklist
      </button>
      {!plan ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            act(async () => {
              setBusy(true);
              try {
                setPlan(
                  await api("/handover", {
                    method: "POST",
                    body: JSON.stringify({
                      year,
                      newYear: year + 1,
                      outgoingIds,
                      copyOpen,
                      invitations,
                    }),
                  }),
                );
              } finally {
                setBusy(false);
              }
            });
          }}
        >
          <p>
            Confira o plano antes de iniciar. O ano de destino será {year + 1}.
            A conta que executa permanece ativa para concluir a passagem.
          </p>
          <fieldset>
            <legend>Contas que serão suspensas</legend>
            {state.members
              .filter((m) => m.active && m.id !== member.id)
              .map((m) => (
                <label className="check-label" key={m.id}>
                  <input
                    type="checkbox"
                    checked={outgoingIds.includes(m.id)}
                    onChange={(e) =>
                      setOutgoing(
                        e.target.checked
                          ? [...outgoingIds, m.id]
                          : outgoingIds.filter((id) => id !== m.id),
                      )
                    }
                  />
                  {m.name} ({m.email})
                </label>
              ))}
          </fieldset>
          <fieldset>
            <legend>Convites da nova mesa e diretorias</legend>
            {invitations.map((invite, index) => (
              <div className="form-grid" key={index}>
                <label>
                  Nome · {invite.department}
                  <input
                    required
                    value={invite.name}
                    onChange={(e) =>
                      setInvitations(
                        invitations.map((v, i) =>
                          i === index ? { ...v, name: e.target.value } : v,
                        ),
                      )
                    }
                  />
                </label>
                <label>
                  E-mail institucional · {invite.department}
                  <input
                    required
                    type="email"
                    value={invite.email}
                    onChange={(e) =>
                      setInvitations(
                        invitations.map((v, i) =>
                          i === index ? { ...v, email: e.target.value } : v,
                        ),
                      )
                    }
                  />
                </label>
              </div>
            ))}
          </fieldset>
          <label className="check-label">
            <input
              type="checkbox"
              checked={copyOpen}
              onChange={(e) => setCopyOpen(e.target.checked)}
            />
            Copiar também itens em aberto (nunca os concluídos)
          </label>
          <button className="primary" disabled={busy}>
            Iniciar passagem para {year + 1}
          </button>
        </form>
      ) : (
        <>
          <p>
            Plano iniciado em {new Date(plan.createdAt).toLocaleString("pt-BR")}
            . Origem: {plan.year}; destino: {plan.newYear}.{" "}
            {plan.boardIds.length} quadros.{" "}
            {plan.copyOpen ? "Com itens em aberto." : "Somente estrutura."}
          </p>
          <ol>
            {steps.map((label, index) => {
              const entry = plan.audit.find((a: any) => a.step === index);
              return (
                <li key={label}>
                  <strong>{label}</strong>
                  {entry ? (
                    <p>
                      Concluído por{" "}
                      {state.members.find((m) => m.id === entry.by)?.name ??
                        entry.by}{" "}
                      em {new Date(entry.at).toLocaleString("pt-BR")}
                    </p>
                  ) : (
                    <p>
                      {plan.step === index
                        ? "Próxima etapa"
                        : "Aguardando etapas anteriores"}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
          {plan.step < 6 && (
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                act(async () => {
                  setBusy(true);
                  try {
                    setPlan(
                      await api(`/handover/${year}/execute`, {
                        method: "POST",
                      }),
                    );
                  } finally {
                    setBusy(false);
                  }
                })
              }
            >
              {busy
                ? "Processando…"
                : `Executar / continuar: ${steps[plan.step]}`}
            </button>
          )}
          {plan.step === 0 && plan.backupId && (
            <p>
              Backup solicitado. O cron conclui a coleta em lotes; acompanhe em
              Dados e arquivos e continue após a conclusão.
            </p>
          )}
          {plan.step === 6 && (
            <p role="status">
              Checklist concluído. Faça a conferência manual das contas
              institucionais e do acesso da nova gestão.
            </p>
          )}
        </>
      )}
      <p>
        Conferir manualmente Firebase, Cloudflare, Supabase, GitHub e domínio
        aaaclp.com sob a conta contato.aaaclp@gmail.com. Os convites não enviam
        e-mail: compartilhe o endereço do Farol com os responsáveis.
      </p>
    </section>
  );
}
