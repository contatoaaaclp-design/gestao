import { departments } from "../shared/marine";
import { MarineGovernance } from "./Marine";
import { exportBackup } from "./backup";
import { BackupSettings } from "./BackupSettings";
import { HandoverSettings } from "./HandoverSettings";
import { PushSettings } from "./PushSettings";
import { EmailSettings } from "./EmailSettings";
import { About } from "./About";
import { NavigationSettings } from "./NavigationSettings";
import { useEffect, useState } from "react";
import {
  Settings,
  Shield,
  Link,
  Users,
  Plus,
  ExternalLink,
  Copy,
  Download,
  Archive,
  Check,
  AlertTriangle,
  KeyRound,
  RefreshCw,
} from "lucide-react";
import { useData, configured } from "./data";
import { act, emit, Avatar, download, Modal, Empty } from "./ui";
export function SettingsView({ openBoard }: { openBoard?: (board: import("../shared/model").Board) => void }) {
  const { state, member, demo, api, put } = useData();
  const [tab, setTab] = useState("team"),
    [email, setEmail] = useState(""),
    [name, setName] = useState(""),
    [role, setRole] = useState("member"),
    [invitedDepartment,setInvitedDepartment] = useState(""),
    [tokens, setTokens] = useState<any[]>([]),
    [secret, setSecret] = useState(""),
    [boardIds, setBoardIds] = useState<string[]>([]),
    [authorization, setAuthorization] = useState("read"),
    [boardScope, setBoardScope] = useState("selected"),
    [validity, setValidity] = useState("30"),
    [connections, setConnections] = useState<Record<string, any>>({}),
    [repo, setRepo] = useState(""),
    [boardId, setBoardId] = useState(""),
    [health, setHealth] = useState<any>(null),
    [loading, setLoading] = useState(false);
  const admin = member?.role === "admin";
  async function load() {
    if (demo) return;
    setLoading(true);
    try {
      const [t, i, h] = await Promise.all([
        api<any[]>("/connector/tokens"),
        api<Record<string, any>>("/integrations"),
        api("/health"),
      ]);
      setTokens(t);
      setConnections(i);
      setHealth(h);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    act(load);
  }, [demo]);
  return (
    <>
      <div className="page-title">
        <div className="eyebrow">UM ESPAÇO DO SEU JEITO</div>
        <h1>Configurações</h1>
        <p>Pessoas, conexões e os cuidados com seus dados.</p>
      </div>
      {!demo && <MarineGovernance/>}
      <EmailSettings />
      <div className="settings-tabs">
        {[
          ["team", "Equipe", Users],
          ["integrations", "Integrações", Link],
          ["muse", "Conector Muse", KeyRound],
          ["data", "Dados e arquivos", Shield],
          ["about", "Sobre", ExternalLink],
          ...(admin ? [["modules", "Módulos", Settings]] : []),
          ...(!demo && admin && (!member?.department || member.department === "Mesa") ? [["handover", "Troca de gestão", Archive]] : []),
        ].map(([id, label, Icon]) => {
          const I = Icon as typeof Users;
          return (
            <button
              className={tab === id ? "active" : ""}
              key={String(id)}
              onClick={() => setTab(String(id))}
            >
              <I size={17} />
              {String(label)}
            </button>
          );
        })}
      </div>
      {demo && (
        <div className="info-banner">
          <Shield size={18} />
          <span>
            Você está no ambiente local. Convites, arquivos e integrações
            externas ficam disponíveis após configurar o Firebase e o backend.
          </span>
        </div>
      )}
      {tab === "modules" ? <NavigationSettings /> : tab === "about" ? <About /> : tab === "handover" ? <HandoverSettings /> : tab === "team" ? (
        <section className="settings-panel">
          <h2>Sua equipe</h2>
          <p>
            Acesso exclusivo para pessoas convidadas. Administradores gerenciam
            os acessos.
          </p>
          {state.members.map((m) => (
            <article className="member-row" key={m.id}>
              <Avatar name={m.name} size={36} />
              <div>
                <strong>{m.name}</strong>
                <small>{m.email}</small>
              </div>
              {admin && m.id !== member!.id ? (
                <>
                  <select
                    aria-label={"Perfil de " + m.name}
                    value={m.role}
                    onChange={(e) =>
                      act(
                        () =>
                          put("members", {
                            ...m,
                            role: e.target.value as "admin" | "member",
                          }),
                        "Perfil atualizado.",
                      )
                    }
                  >
                    <option value="admin">Administrador</option>
                    <option value="member">Membro</option>
                  </select>
                  <label className="capacity-input">
                    h/semana
                    <input
                      aria-label={"Capacidade semanal de " + m.name}
                      type="number"
                      min="0"
                      max="168"
                      defaultValue={m.capacity}
                      onBlur={(e) => {
                        if (Number(e.target.value) !== m.capacity)
                          act(
                            () =>
                              put("members", {
                                ...m,
                                capacity: Number(e.target.value),
                              }),
                            "Capacidade atualizada.",
                          );
                      }}
                    />
                  </label>
                </>
              ) : (
                <>
                  <span className="tag">
                    {m.role === "admin" ? "Administrador" : "Membro"}
                  </span>
                  <span>{m.capacity ? `${m.capacity} h/semana` : "Capacidade a confirmar"}</span>
                </>
              )}
              {admin && m.id !== member!.id && (
                <button
                  className="secondary small"
                  onClick={() =>
                    act(
                      () => put("members", { ...m, active: !m.active }),
                      m.active ? "Acesso suspenso." : "Acesso ativado.",
                    )
                  }
                >
                  {m.active ? "Suspender" : "Ativar"}
                </button>
              )}
            </article>
          ))}
          {admin && <TeamEditor />}
          {admin && (
            <form
              className="invite-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (demo) {
                  emit("Convites exigem a conexão com Firebase.", true);
                  return;
                }
                act(async () => {
                  await api("/invitations", {
                    method: "POST",
                    body: JSON.stringify({ email, name, role, department: invitedDepartment }),
                  });
                  setEmail("");
                  setName("");
                }, "Convite criado. Compartilhe o endereço do sistema com a pessoa.");
              }}
            >
              <h3>Convidar uma pessoa</h3>
              <div className="form-grid">
                <label>
                  Nome
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <label>
                  E-mail Google
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                <label>
                  Perfil
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  >
                    <option value="member">Membro</option>
                    <option value="admin">Administrador</option>
                  </select>
                </label>
              </div>
              <label>Diretoria<select value={invitedDepartment} onChange={e=>setInvitedDepartment(e.target.value)}><option value="">a confirmar</option>{departments.map(d=><option key={d}>{d}</option>)}</select></label>
              <button className="primary">
                <Plus size={17} /> Criar convite
              </button>
              <p className="hint">
                Não enviamos e-mail automaticamente. A pessoa entra com Google e
                verifica o convite no primeiro acesso.
              </p>
            </form>
          )}
        </section>
      ) : tab === "integrations" ? (
        <section className="settings-panel">
          <div className="section-heading">
            <h2>Conecte seu trabalho</h2>
            <button
              className="icon"
              onClick={() => act(load)}
              aria-label="Atualizar integrações"
            >
              <RefreshCw size={17} />
            </button>
          </div>
          <div className="integration-cards">
            {[
              {
                id: "google",
                name: "Google Workspace",
                description:
                  "Gmail e Agenda: sincronizar atividades, criar reuniões e enviar mensagens autorizadas.",
                letter: "G",
                color: "#4285f4",
              },
              {
                id: "github",
                name: "GitHub",
                description:
                  "Conectar um repositório para importar issues e acompanhar pull requests.",
                letter: "GH",
                color: "#252a40",
              },
            ].map((i) => (
              <article className="integration-card" key={i.id}>
                <span className="integration-logo" style={{ color: i.color }}>
                  {i.letter}
                </span>
                <div>
                  <h3>{i.name}</h3>
                  <p>{i.description}</p>
                  <small>
                    {connections[i.id]?.connected
                      ? "Conectado à sua conta"
                      : "Não conectado"}
                  </small>
                </div>
                <button
                  className="secondary"
                  disabled={demo}
                  onClick={() =>
                    act(async () => {
                      const result = await api<{ url: string }>(
                        `/integrations/${i.id}/start`,
                        { method: "POST" },
                      );
                      location.assign(result.url);
                    })
                  }
                >
                  {connections[i.id]?.connected ? "Reconectar" : "Conectar"}{" "}
                  <ExternalLink size={14} />
                </button>
                {connections[i.id]?.connected && (
                  <button
                    className="danger"
                    onClick={() =>
                      act(async () => {
                        await api(`/integrations/${i.id}`, {
                          method: "DELETE",
                        });
                        await load();
                      }, "Conexão removida.")
                    }
                  >
                    Desconectar
                  </button>
                )}
              </article>
            ))}
          </div>
          <form
            className="integration-mapping"
            onSubmit={(e) => {
              e.preventDefault();
              act(
                () =>
                  api("/integrations/github/sync", {
                    method: "POST",
                    body: JSON.stringify({ repo, boardId }),
                  }),
                "Issues sincronizadas.",
              );
            }}
          >
            <h3>Sincronizar issues do GitHub</h3>
            <div className="form-grid">
              <label>
                Repositório
                <input
                  required
                  placeholder="organizacao/repositorio"
                  value={repo}
                  onChange={(e) => setRepo(e.target.value)}
                />
              </label>
              <label>
                Quadro de desenvolvimento
                <select
                  required
                  value={boardId}
                  onChange={(e) => setBoardId(e.target.value)}
                >
                  <option value="">Selecione</option>
                  {state.boards
                    .filter((b) => b.module === "dev")
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            <button className="primary" disabled={demo}>
              Sincronizar agora
            </button>
          </form>
          <GoogleActions connected={!!connections.google?.connected} />
          {health?.integrations && (
            <p className="hint">
              Configuração do servidor: Google{" "}
              {health.integrations.google ? "pronto" : "pendente"} · GitHub{" "}
              {health.integrations.github ? "pronto" : "pendente"}.
            </p>
          )}
        </section>
      ) : tab === "muse" ? (
        <section className="settings-panel">
          <span className="tag purple">MUSE · CUSTOM CONNECTOR</span>
          <h2>Converse no Muse. Execute no Farol.</h2>
          <p>
            Escolha consulta, propostas com confirmação, escrita direta sem exclusão ou acesso completo.
            O Muse sempre respeita as permissões atuais da sua conta no Farol.
          </p>
          <div className="muse-flow">
            <span>Pedido no Muse</span>
            <span>Consulta autorizada</span>
            <span>{["direct", "full"].includes(authorization) ? "Execução direta autorizada" : authorization === "read" ? "Somente consulta" : "Proposta no Farol"}</span>
            <span>{["direct", "full"].includes(authorization) ? "Histórico no Farol" : authorization === "read" ? "Quadros autorizados" : "Sua confirmação"}</span>
          </div>
          <form
            className="token-form"
            onSubmit={(e) => {
              e.preventDefault();
              act(async () => {
                const r = await api<{ token: string }>("/connector/tokens", {
                  method: "POST",
                  body: JSON.stringify({
                    name: "Muse",
                    boardIds,
                    boardScope,
                    scopes: authorization === "full" ? ["read", "propose", "write", "delete"] : authorization === "direct" ? ["read", "write"] : authorization === "propose" ? ["read", "propose"] : ["read"],
                    expiresInDays: validity === "never" ? null : Number(validity),
                  }),
                });
                setSecret(r.token);
                await load();
              });
            }}
          >
            <h3>Criar credencial individual</h3>
            <label>Alcance da credencial<select value={boardScope} onChange={e => setBoardScope(e.target.value)}><option value="selected">Somente os quadros selecionados</option><option value="all">Todos os quadros acessíveis, inclusive futuros</option></select></label>
            <p>{boardScope === "all" ? "Novos quadros entram automaticamente quando sua conta tiver acesso. Só a mesa pode criar quadros pela API." : "Novos quadros não entram automaticamente nesta credencial."}</p>
            {boardScope === "selected" && <fieldset>
              <legend>Quadros autorizados</legend>
              {state.boards
                .filter((b) => !b.archived)
                .map((b) => (
                  <label className="check-label" key={b.id}>
                    <input
                      type="checkbox"
                      checked={boardIds.includes(b.id)}
                      onChange={(e) =>
                        setBoardIds(
                          e.target.checked
                            ? [...boardIds, b.id]
                            : boardIds.filter((id) => id !== b.id),
                        )
                      }
                    />
                    {b.name}
                  </label>
                ))}
            </fieldset>}
            <label>Autorização da API<select value={authorization} onChange={e => setAuthorization(e.target.value)}><option value="read">Somente consulta</option><option value="propose">Consulta e propostas com confirmação</option><option value="direct">Escrita direta sem exclusão</option><option value="full">Acesso completo: execução direta e exclusão</option></select></label>
            <p>{authorization === "full" ? "O Muse poderá criar, editar e excluir dados dos quadros sem confirmação na caixa de entrada. A mesa pode administrar quadros; diretorias continuam limitadas às suas permissões. Itens vão à lixeira e quadros são arquivados." : authorization === "direct" ? "O Muse poderá criar e editar sem confirmação. Esta credencial não pode excluir ou arquivar dados. Combine com os quadros selecionados e validade de 1 ano para a diretoria." : authorization === "propose" ? "Alterações são propostas para revisão no Farol." : "Esta credencial não permite alterações."}</p>
            <p>Somente o acesso completo permite exclusão. Exclusões definitivas são irreversíveis; itens na lixeira e quadros arquivados seguem as regras de restauração do Farol.</p>
            {authorization === "direct" && <p>Para uma diretoria, selecione os seis quadros compartilhados e o quadro da própria diretoria. Financeiro e quadros de outras diretorias não entram nessa autorização.</p>}
            <label>Validade da credencial<select value={validity} onChange={e => setValidity(e.target.value)}><option value="30">30 dias</option><option value="90">90 dias</option><option value="365">1 ano</option><option value="never">Sem expiração, até revogar</option></select></label>
            <p>Revogar a credencial, suspender a conta ou perder acesso ao quadro interrompe o acesso correspondente, mesmo sem expiração.</p>
            <button className="primary" disabled={demo || (boardScope === "selected" && !boardIds.length)}>
              <KeyRound size={17} /> Gerar credencial · {validity === "never" ? "sem expiração" : validity + " dias"}
            </button>
          </form>
          {admin && <div className="connector-instructions">
            <h3>Visão geral do Muse</h3>
            <p>Prepare os resumos dos dados antigos após a liberação da cota. Cada clique processa até 50 registros por quadro; repita até todos ficarem prontos. Depois disso, os resumos acompanham as gravações.</p>
            <button disabled={demo || loading} onClick={() => act(async () => {
              setLoading(true);
              try {
                let ready = 0;
                for (const board of state.boards.filter(b => !b.archived)) {
                  const result = await api<{ready:boolean}>(`/boards/${board.id}/connector-overview/prepare`, {method:"POST"});
                  if (result.ready) ready++;
                }
                emit(`${ready} de ${state.boards.filter(b => !b.archived).length} resumos prontos. Se houver pendências, clique novamente para continuar.`);
              } finally { setLoading(false); }
            })}>Preparar próxima página dos resumos</button>
          </div>}
          {tokens.map((t) => (
            <div className="restore-row" key={t.id}>
              <span>
                {t.name} · {t.expiresAt === null ? "sem expiração" : "expira em " + new Date(t.expiresAt).toLocaleDateString("pt-BR")} · {t.boardScope === "all" ? "todos os quadros acessíveis e futuros" : "quadros selecionados"} · {t.scopes.includes("write") ? "execução direta" + (t.scopes.includes("delete") ? " e exclusão" : "") : t.scopes.includes("propose") ? "propostas com confirmação" : "consulta"}{" "}
                {t.revoked ? "· revogada" : ""}
              </span>
              <button
                disabled={t.revoked}
                className="danger"
                onClick={() =>
                  act(async () => {
                    await api(`/connector/tokens/${t.id}`, {
                      method: "DELETE",
                    });
                    await load();
                  }, "Credencial revogada.")
                }
              >
                Revogar
              </button>
            </div>
          ))}
          <div className="connector-instructions">
            <h3>Conectar no Muse</h3>
            <p>
              Peça ao Muse para criar um conector personalizado usando esta
              documentação:
            </p>
            <code>{location.origin}/api/v1/openapi.json</code>
            <p>
              Cadastre a credencial no armazenamento seguro de credenciais do
              Muse. Comece pedindo uma listagem de projetos de teste.
            </p>
            <button
              className="secondary"
              onClick={() =>
                act(
                  () =>
                    navigator.clipboard.writeText(
                      `Crie um conector personalizado para o Farol usando a documentação OpenAPI em ${location.origin}/api/v1/openapi.json. Use autenticação Bearer com a credencial que vou cadastrar no armazenamento seguro. Primeiro consulte GET /connector/permissions e liste os quadros autorizados, seguindo a paginação. Use a execução direta somente se o escopo write estiver autorizado; sem ele, alterações devem ser propostas e confirmadas no Farol. Exclusões exigem o escopo delete. Respeite as permissões retornadas pelo servidor.`,
                    ),
                  "Instrução copiada.",
                )
              }
            >
              Copiar instrução
            </button>
          </div>
        </section>
      ) : (
        <section className="settings-panel">
          <h2>Dados e armazenamento</h2>
          <div className="health-grid">
            <div>
              <strong>Banco e autenticação</strong>
              <span>
                Firebase {configured ? "configurado" : "aguarda configuração"}
              </span>
            </div>
            <div>
              <strong>Arquivos privados</strong>
              <span>
                {health?.storage
                  ? "Supabase configurado"
                  : "Supabase aguarda configuração"}
              </span>
            </div>
            <div>
              <strong>Credenciais no backend</strong>
              <span>
                {health?.firebase
                  ? "Firebase configurado"
                  : demo
                    ? "Não utilizadas na demonstração"
                    : "Aguardando verificação"}
              </span>
            </div>
          </div>
          <p>
            Não há upgrade automático. A aplicação depende das cotas gratuitas;
            respostas de limite são exibidas sem descartar seus dados.
          </p>
          <button
            className="secondary"
            onClick={() =>
              act(async () => {
                const backup = demo
                  ? {
                      version: 1,
                      exportedAt: new Date().toISOString(),
                      members: state.members,
                      boards: state.boards,
                      collections: Object.fromEntries(
                        state.boards.map((b) => [
                          b.id,
                          Object.fromEntries(
                            [
                              "items",
                              "comments",
                              "automations",
                              "documents",
                              "activities",
                              "attachments",
                            ].map((k) => [
                              k,
                              (
                                state[k as keyof typeof state] as {
                                  boardId?: string;
                                }[]
                              ).filter((v) => v.boardId === b.id),
                            ]),
                          ),
                        ]),
                      ),
                    }
                  : await exportBackup(api);
                download(
                  `farol-backup-${new Date().toISOString().slice(0, 10)}.json`,
                  JSON.stringify(backup, null, 2),
                  "application/json",
                );
              }, "Exportação gerada.")
            }
          >
            <Download size={17} /> Exportar dados acessíveis
          </button>
          <p className="hint">
            O backup contém dados e metadados de anexos; arquivos binários são
            baixados separadamente. A restauração é administrativa pelo script
            documentado no repositório.
          </p>
          <BackupSettings />
          <PushSettings />
          <h3>Quadros arquivados</h3>
          {state.boards
            .filter((b) => b.archived)
            .map((b) => (
              <div className="restore-row" key={b.id}>
                <span>{b.name}</span>
                <button onClick={() => openBoard?.(b)}>Consultar</button>
                {!b.readOnly && <button
                  onClick={() =>
                    act(
                      () =>
                        put("boards", {
                          ...b,
                          archived: false,
                          updatedAt: new Date().toISOString(),
                        }),
                      "Quadro restaurado.",
                    )
                  }
                >
                  Restaurar
                </button>}
              </div>
            ))}
          {!state.boards.some((b) => b.archived) && (
            <p className="hint">Nenhum quadro arquivado.</p>
          )}
        </section>
      )}
      {secret && (
        <Modal title="Credencial do Muse" close={() => setSecret("")}>
          <div className="modal-body">
            <p>Copie agora. Esta credencial não será exibida novamente.</p>
            <textarea readOnly value={secret} />
            <button
              className="primary"
              onClick={() =>
                act(
                  () => navigator.clipboard.writeText(secret),
                  "Credencial copiada.",
                )
              }
            >
              Copiar credencial
            </button>
            <small>
              Ela permite somente os quadros e as ações selecionados. Revogue
              quando não precisar mais.
            </small>
          </div>
        </Modal>
      )}
    </>
  );
}
function TeamEditor() {
  const { state, put } = useData();
  const [selected, setSelected] = useState(""),
    [name, setName] = useState(""),
    [memberIds, setMemberIds] = useState<string[]>([]);
  return (
    <form
      className="invite-form"
      onSubmit={(e) => {
        e.preventDefault();
        act(async () => {
          await put("teams", {
            id: selected || crypto.randomUUID(),
            name: name.trim(),
            memberIds,
          });
          setSelected("");
          setName("");
          setMemberIds([]);
        }, "Equipe salva.");
      }}
    >
      <h3>Equipes e acesso compartilhado</h3>
      <label>
        Equipe
        <select
          value={selected}
          onChange={(e) => {
            const t = state.teams.find((t) => t.id === e.target.value);
            setSelected(e.target.value);
            setName(t?.name ?? "");
            setMemberIds(t?.memberIds ?? []);
          }}
        >
          <option value="">Criar nova equipe</option>
          {state.teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Nome
        <input
          required
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex.: Comercial"
        />
      </label>
      <fieldset>
        <legend>Pessoas da equipe</legend>
        {state.members
          .filter((m) => m.active)
          .map((m) => (
            <label className="check-label" key={m.id}>
              <input
                type="checkbox"
                checked={memberIds.includes(m.id)}
                onChange={(e) =>
                  setMemberIds(
                    e.target.checked
                      ? [...memberIds, m.id]
                      : memberIds.filter((id) => id !== m.id),
                  )
                }
              />
              {m.name}
            </label>
          ))}
      </fieldset>
      <button className="primary" disabled={!name.trim()}>
        Salvar equipe
      </button>
    </form>
  );
}
function GoogleActions({ connected }: { connected: boolean }) {
  const { api, demo, state } = useData();
  const [ticketBoard, setTicketBoard] = useState("");
  const [to, setTo] = useState(""),
    [subject, setSubject] = useState(""),
    [body, setBody] = useState(""),
    [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    [events, setEvents] = useState<any[]>([]),
    [messages, setMessages] = useState<any[]>([]),
    [confirm, setConfirm] = useState(false);
  return (
    <div className="google-actions">
      <h3>Entrada de tickets pelo Gmail</h3>
      <p className="hint">
        Mensagens recebidas na caixa de entrada após a ativação viram tickets. A
        sincronização é incremental, em lotes de cinco mensagens.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          act(
            () =>
              api("/integrations/google/tickets", {
                method: "POST",
                body: JSON.stringify({ boardId: ticketBoard }),
              }),
            "Entrada de tickets ativada para novas mensagens.",
          );
        }}
      >
        <label>
          Quadro de atendimento
          <select
            required
            value={ticketBoard}
            onChange={(e) => setTicketBoard(e.target.value)}
          >
            <option value="">Selecione</option>
            {state.boards
              .filter((b) => b.module === "service")
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
          </select>
        </label>
        <div className="detail-save">
          <button className="primary" disabled={demo || !connected}>
            Ativar entrada
          </button>
          <button
            type="button"
            className="secondary"
            disabled={demo || !connected}
            onClick={() =>
              act(
                () =>
                  api("/integrations/google/tickets/sync", { method: "POST" }),
                "Lote da caixa de entrada processado.",
              )
            }
          >
            Sincronizar agora
          </button>
        </div>
      </form>
      <h3>Central de comunicação</h3>
      <p className="hint">
        Envio de e-mail sempre exige confirmação. Eventos são criados no seu
        calendário principal.
      </p>
      <button
        className="secondary"
        disabled={demo || !connected}
        onClick={() =>
          act(async () => {
            const r = await api<any>("/integrations/google/activity");
            setEvents(r.events ?? []);
            setMessages(r.messages ?? []);
          })
        }
      >
        Consultar e-mails recentes e agenda
      </button>
      <div className="activity-preview">
        {messages.map((m) => (
          <article key={m.id}>
            <strong>{m.subject}</strong>
            <p>{m.from}</p>
            <small>{m.snippet}</small>
          </article>
        ))}
        {events.map((e) => (
          <article key={e.id}>
            <strong>{e.summary}</strong>
            <p>{e.start?.dateTime ?? e.start?.date}</p>
          </article>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setConfirm(true);
        }}
      >
        <div className="form-grid">
          <label>
            Destinatário
            <input
              required
              type="email"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
          <label>
            Assunto / título
            <input
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </label>
        </div>
        <label>
          Mensagem
          <textarea
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        <button className="primary" disabled={demo || !connected}>
          Revisar e enviar e-mail
        </button>
      </form>
      <form
        className="event-form"
        onSubmit={(e) => {
          e.preventDefault();
          act(
            () =>
              api("/integrations/google/events", {
                method: "POST",
                body: JSON.stringify({
                  summary: subject,
                  description: body,
                  start: new Date(start).toISOString(),
                  end: new Date(end).toISOString(),
                }),
              }),
            "Evento criado.",
          );
        }}
      >
        <div className="form-grid">
          <label>
            Início da reunião
            <input
              required
              type="datetime-local"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
          <label>
            Fim
            <input
              required
              type="datetime-local"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </label>
        </div>
        <button
          className="secondary"
          disabled={demo || !connected || !subject.trim()}
        >
          Criar evento com o título acima
        </button>
      </form>
      {confirm && (
        <Modal
          title="Confirmar envio de e-mail"
          close={() => setConfirm(false)}
        >
          <div className="modal-body">
            <p>
              <strong>Para:</strong> {to}
            </p>
            <p>
              <strong>Assunto:</strong> {subject}
            </p>
            <pre>{body}</pre>
            <button
              className="primary"
              onClick={() =>
                act(async () => {
                  await api("/integrations/google/send", {
                    method: "POST",
                    body: JSON.stringify({
                      to,
                      subject,
                      body,
                      confirmed: true,
                    }),
                  });
                  setConfirm(false);
                  setBody("");
                }, "E-mail enviado.")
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
