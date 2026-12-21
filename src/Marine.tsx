import { useEffect, useState } from "react";
import { RecurrenceControls } from "./RecurrenceControls";
import {
  Waves,
  ArrowUpRight,
  ShieldCheck,
  RefreshCw,
  CalendarDays,
} from "lucide-react";
import { useData } from "./data";
import { PwaInstallButton } from "./PwaControls";
import {
  type Board,
  type Item,
  canEditBoard,
  visibleItems,
} from "../shared/model";
import {
  departments,
  marine,
  needsAttention,
  type ItemTemplate,
} from "../shared/marine";
import { act, Empty, dateLabel, emit, download } from "./ui";

export function MarineLanding() {
  const data = useData();
  return (
    <div className="landing marine-landing">
      <nav>
        <a className="brand" href="/">
          <Waves size={30} /> marine<span className="brand-dot">2027</span>
        </a>
        <div className="landing-links">
          <PwaInstallButton />
          <button className="secondary" onClick={() => act(data.login)}>
            Entrar
          </button>
        </div>
      </nav>
      <section className="marine-hero">
        <div className="eyebrow">AAACLP · SÃO VICENTE/SP</div>
        <h1>
          Uma gestão.
          <br />
          Na mesma <em>onda.</em>
        </h1>
        <p>
          O espaço da Gestão Marine 2027 para conectar a mesa, as cinco
          diretorias e as demandas da Atlética.
        </p>
        <div className="hero-buttons">
          <button className="primary" onClick={() => act(data.login)}>
            Entrar com Google <ArrowUpRight size={18} />
          </button>
          <button className="secondary" onClick={data.enterDemo}>
            Explorar demonstração
          </button>
        </div>
        <small>Acesso por convite · 01/01/2027 a 31/12/2027</small>
        <div className="marine-wave" aria-hidden="true">
          <Waves size={180} strokeWidth={1} />
        </div>
      </section>
      <section className="marine-intro">
        <div>
          <ShieldCheck />
          <h2>Clareza para toda a gestão</h2>
          <p>
            Reunião → ata → Agenda → Farol. Cada encaminhamento encontra sua
            diretoria; informações sem definição ficam a confirmar.
          </p>
        </div>
        <div>
          <CalendarDays />
          <h2>Copa UNESP 2027</h2>
          <p>
            04 a 07 de setembro · São Vicente/SP. Os demais eventos aguardam
            confirmação de data.
          </p>
        </div>
      </section>
      <footer>
        <strong>{marine.name}</strong>
        <p>{marine.legal}</p>
        <small>Português · America/Sao_Paulo · BRL</small>
      </footer>
    </div>
  );
}
type Dashboard = {
  today: string;
  items: Item[];
  boards: Board[];
  attention: Item[];
  meetings: Item[];
  truncated: boolean;
  stoppedDays: number;
};
export function MarineHub({
  mine = false,
  open,
}: {
  mine?: boolean;
  open: (board: Board) => void;
}) {
  const { state, api, demo, member } = useData();
  const [data, setData] = useState<Dashboard | null>(null),
    [loading, setLoading] = useState(false),
    [department, setDepartment] = useState(""),
    [person, setPerson] = useState("");
  async function load() {
    if (demo) return;
    setLoading(true);
    try {
      setData(await api<Dashboard>("/marine/dashboard"));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    act(load);
  }, [demo, member?.id]);
  if (!demo && !data) return <section className="marine-hub"><h1>{loading ? "Consultando demandas…" : "Dados a confirmar"}</h1><p>O resumo só é exibido depois que os dados do servidor forem carregados.</p><button className="secondary" disabled={loading} onClick={()=>act(load)}>Atualizar</button></section>;
  const items = visibleItems(demo ? state.items : (data?.items ?? [])).filter(
    (i) => !i.parentId,
  );
  const boards = demo ? state.boards : (data?.boards ?? []);
  const mineItems = items.filter(
    (i) =>
      (person
        ? person.startsWith("person:")
          ? i.responsiblePerson === person.slice(7)
          : i.owner === person
        : department
          ? i.department === department
          : i.owner === member?.id ||
            (!!member?.department && i.department === member.department)) &&
      i.status !== "Feito",
  );
  const attention = items.filter((i) => needsAttention(i));
  const rows = (list: Item[]) =>
    list.length ? (
      <div className="marine-demand-list">
        {list.map((i) => (
          <button
            key={i.boardId + i.id}
            onClick={() => {
              const board = boards.find((b) => b.id === i.boardId);
              if (board) open(board);
            }}
          >
            <span>
              <strong>{i.name}</strong>
              <small>
                {boards.find((b) => b.id === i.boardId)?.name} ·{" "}
                {i.responsiblePerson ||
                  state.members.find((m) => m.id === i.owner)?.name ||
                  "Responsável a confirmar"}
              </small>
            </span>
            <span>{i.status}</span>
            <span>{i.due ? dateLabel(i.due) : "Prazo a confirmar"}</span>
          </button>
        ))}
      </div>
    ) : (
      <Empty title="Nenhuma demanda neste conjunto" />
    );
  return (
    <section className="marine-hub">
      <div className="section-heading">
        <div>
          <div className="eyebrow">{marine.management}</div>
          <h1>{mine ? "Minhas demandas" : "Resumo diário"}</h1>
          <p>
            {new Intl.DateTimeFormat("pt-BR", {
              timeZone: marine.timezone,
              dateStyle: "full",
            }).format(new Date())}
          </p>
        </div>
        <button
          className="secondary"
          disabled={loading}
          onClick={() => act(load)}
        >
          <RefreshCw size={15} /> Atualizar
        </button>
      </div>
      {data?.truncated && (
        <p className="error-banner">
          Consulta limitada a 1.000 itens por quadro. Exporte o quadro para
          conferir o conjunto completo.
        </p>
      )}
      {mine ? (
        <>
          <div className="marine-filters">
            <label>
              Por diretoria
              <select
                value={department}
                onChange={(e) => {
                  setDepartment(e.target.value);
                  setPerson("");
                }}
              >
                <option value="">Minha pessoa ou diretoria</option>
                {departments.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </label>
            <label>
              Por pessoa
              <select
                value={person}
                onChange={(e) => {
                  setPerson(e.target.value);
                  setDepartment("");
                }}
              >
                <option value="">Minha pessoa ou diretoria</option>
                {marine.officers.map(([role, name]) => (
                  <option key={name} value={"person:" + name}>
                    {name} · {role}
                  </option>
                ))}
                {state.members
                  .filter((m) => m.active)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          {rows(mineItems)}
        </>
      ) : (
        <>
          <div className="marine-summary">
            <article>
              <span>Pendências abertas</span>
              <strong>
                {items.filter((i) => i.status !== "Feito").length}
              </strong>
            </article>
            <article>
              <span>Reuniões do dia</span>
              <strong>{data?.meetings.length ?? 0}</strong>
            </article>
            <article>
              <span>Diretorias</span>
              <strong>5</strong>
            </article>
          </div>
          <h2>Reuniões do dia</h2>
          {rows(data?.meetings ?? [])}
          {member?.role === "admin" && (
            <>
              <h2>Precisa de atenção</h2>
              <p className="hint">
                Vencidas, bloqueadas ou com status Parado sem atualização há 7
                dias. A regra de 7 dias pode ser ajustada no código; não cria
                prazos.
              </p>
              {[...departments, "a confirmar"].map((d) => {
                const list = attention.filter(
                  (i) => (i.department || "a confirmar") === d,
                );
                return list.length ? (
                  <section key={d}>
                    <h3>{d}</h3>
                    {rows(list)}
                  </section>
                ) : null;
              })}
              {!attention.length && <Empty title="Sem alertas neste momento" />}
            </>
          )}
          <h2>Pendências abertas</h2>
          {rows(items.filter((i) => i.status !== "Feito"))}
          <h2>Quadros da gestão</h2>
          <div className="overview-boards">
            {boards.map((b) => (
              <button key={b.id} onClick={() => open(b)}>
                <h3>{b.name}</h3>
                <p>{b.description}</p>
                <small>{b.dateNote ?? "data a confirmar"}</small>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
export function MarineItemTools({ board, item }: { board: Board; item: Item }) {
  const { api, demo, member, state } = useData();
  const [name, setName] = useState(""),
    [department, setDepartment] = useState(""),
    [target, setTarget] = useState(""),
    [owner, setOwner] = useState(""),
    [due, setDue] = useState(""),
    [reviewed, setReviewed] = useState(false),
    [actionId, setActionId] = useState(() => crypto.randomUUID());
  const targetBoards = state.boards.filter(
    (b) =>
      b.id !== board.id &&
      b.accessPolicy !== "mesa" &&
      (!b.department || b.department === department),
  );
  return (
    <section className="marine-tools">
      {canEditBoard(board, member!) && (
        <button
          className="secondary"
          onClick={() =>
            act(async () => {
              if (demo)
                throw Error("Modelos Marine exigem o backend conectado.");
              await api(
                `/marine/boards/${board.id}/templates/${crypto.randomUUID()}`,
                {
                  method: "PUT",
                  body: JSON.stringify({ itemId: item.id, name: item.name }),
                },
              );
            }, "Modelo salvo. Datas e responsável não serão copiados.")
          }
        >
          Salvar item como modelo reutilizável
        </button>
      )}
      {board.id === "marine-2027-atas" &&
        member?.role === "admin" &&
        !item.parentId && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              act(async () => {
                await api(
                  `/marine/boards/${board.id}/meetings/${item.id}/actions/${actionId}`,
                  {
                    method: "POST",
                    body: JSON.stringify({
                      name,
                      department,
                      targetBoardId: target,
                      owner,
                      due,
                      agendaReviewed: reviewed,
                    }),
                  },
                );
                setName("");
                setDue("");
                setActionId(crypto.randomUUID());
              }, "Encaminhamento registrado na ata e no quadro de destino.");
            }}
          >
            <h3>Reunião → ata → Agenda → Farol</h3>
            <p>
              Salve o link da ata no Drive. Registre apenas os encaminhamentos
              definidos nela.
            </p>
            <div className="form-grid">
              <label>
                Encaminhamento
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label>
                Diretoria responsável
                <select
                  required
                  value={department}
                  onChange={(e) => {
                    setDepartment(e.target.value);
                    setTarget("");
                    setOwner("");
                  }}
                >
                  <option value="">a confirmar</option>
                  {departments.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </label>
              <label>
                Quadro de destino
                <select
                  required
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                >
                  <option value="">Escolha o quadro</option>
                  {targetBoards.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Responsável
                <select
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                >
                  <option value="">a confirmar</option>
                  {state.members
                    .filter(
                      (m) =>
                        m.active &&
                        (m.department === department || m.role === "admin"),
                    )
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Prazo definido na ata (opcional)
                <input
                  type="date"
                  value={due}
                  onChange={(e) => setDue(e.target.value)}
                />
              </label>
            </div>
            <label className="checkbox-row">
              <input
                required
                type="checkbox"
                checked={reviewed}
                onChange={(e) => setReviewed(e.target.checked)}
              />{" "}
              Conferi a Agenda. Sem data definida, nenhum evento deve ser
              criado.
            </label>
            <small>
              A conferência da Agenda é manual; este botão não cria eventos no
              Google.
            </small>
            <button className="primary" disabled={!reviewed}>
              Registrar encaminhamento
            </button>
          </form>
        )}
    </section>
  );
}
export function TemplatesPanel({ board }: { board: Board }) {
  const { api, demo } = useData();
  const [templates, setTemplates] = useState<ItemTemplate[]>([]),
    [due, setDue] = useState("");
  useEffect(() => {
    if (!demo)
      act(async () =>
        setTemplates(
          await api<ItemTemplate[]>(`/marine/boards/${board.id}/templates`),
        ),
      );
  }, [board.id, demo]);
  return (
    <section className="settings-panel">
      <h2>Modelos reutilizáveis</h2>
      <p>
        Salve uma demanda existente como modelo nos detalhes do item. Cada
        aplicação cria uma nova demanda sem responsável ou data presumidos.
      </p>
      <label>
        Prazo desta nova demanda (opcional)
        <input
          type="date"
          value={due}
          onChange={(e) => setDue(e.target.value)}
        />
      </label>
      {templates.map((t) => (
        <article key={t.id}>
          <h3>{t.name}</h3>
          <p>{t.description}</p>
          <RecurrenceControls board={board} template={t} />
          <button
            className="primary"
            onClick={() =>
              act(async () => {
                await api(
                  `/marine/boards/${board.id}/templates/${t.id}/apply`,
                  {
                    method: "POST",
                    body: JSON.stringify({
                      id: crypto.randomUUID(),
                      name: t.name,
                      due,
                    }),
                  },
                );
              }, "Demanda criada a partir do modelo.")
            }
          >
            Usar modelo
          </button>
        </article>
      ))}
      {!templates.length && <Empty title="Nenhum modelo salvo" />}
    </section>
  );
}
export function MarineGovernance() {
  const { api, member, demo } = useData();
  const [data, setData] = useState<any>(null),
    [provider, setProvider] = useState("Firebase"),
    [metric, setMetric] = useState(""),
    [used, setUsed] = useState(""),
    [limit, setLimit] = useState(""),
    [unit, setUnit] = useState(""),
    [period, setPeriod] = useState("");
  const [report, setReport] = useState<any>(null);
  async function load() {
    if (!demo && member?.role === "admin") {
      setData(await api("/marine/quotas"));
      setReport(await api("/marine/import-report"));
    }
  }
  useEffect(() => {
    act(load);
  }, [demo, member?.role]);
  return (
    <section className="settings-panel marine-governance">
      <h2>{marine.name}</h2>
      <p>{marine.legal}</p>
      <h3>{marine.management} · 01/01 a 31/12/2027</h3>
      <p>Mesa: contato.aaaclp@gmail.com. Os cargos usam a mesma conta.</p>
      {marine.officers.map(([role, name]) => (
        <p key={role}>
          <strong>{role}:</strong> {name}
        </p>
      ))}
      <p>
        Instagram {marine.instagram}: somente o Muse da mesa. Não há integração
        de publicação no Instagram para diretorias.
      </p>
      <p>
        Links no Google Drive preservam o arquivo original. Pastas por gestão e
        diretoria: a confirmar.
      </p>
      {member?.role === "admin" && (
        <>
          {report && (
            <section>
              <h3>Conferência da importação monday</h3>
              <p>
                {report.totalVerified} / {report.totalExpected} itens
                conferidos.
              </p>
              {report.counts?.map((r: any) => (
                <p key={r.boardId}>
                  {r.name}: {r.verified} / {r.expected}{" "}
                  {r.match ? "✓" : "— revisar"}
                </p>
              ))}
              <p>{report.notes}</p>
              <p>
                Pendências de correspondência: {report.unresolved?.length ?? 0}.
                Datas 2027 sem prazo, conforme orientação da mesa.
              </p>
              <button
                className="secondary"
                onClick={() =>
                  download(
                    "conferencia-monday.json",
                    JSON.stringify(report, null, 2),
                    "application/json",
                  )
                }
              >
                Baixar relatório
              </button>
              <button
                className="secondary"
                onClick={() =>
                  act(async () => {
                    const records: unknown[] = [];
                    let pageToken = "";
                    do {
                      const page = await api<{
                        items: unknown[];
                        nextPageToken?: string;
                      }>(
                        "/marine/import-sources" +
                          (pageToken
                            ? "?pageToken=" + encodeURIComponent(pageToken)
                            : ""),
                      );
                      records.push(...page.items);
                      pageToken = page.nextPageToken ?? "";
                    } while (pageToken);
                    download(
                      "originais-monday-mesa.json",
                      JSON.stringify(records, null, 2),
                      "application/json",
                    );
                  })
                }
              >
                Exportar originais (restrito à mesa)
              </button>
            </section>
          )}
          <h3>Cotas dos planos gratuitos</h3>
          <p>
            As leituras totais dos provedores não estão conectadas. Os
            indicadores abaixo são medições manuais dos consoles, com data de
            conferência. Uma medição desatualizada não garante saldo disponível.
          </p>
          <div className="marine-filters">
            {Object.entries(data?.links ?? {}).map(([name, url]) => (
              <a key={name} target="_blank" rel="noreferrer" href={String(url)}>
                Consultar {name} ↗
              </a>
            ))}
          </div>
          {data?.snapshots?.length ? (
            data.snapshots.map((s: any) => (
              <article key={s.id}>
                <strong>
                  {s.provider} · {s.metric}
                </strong>
                <p>
                  {s.used} / {s.limit} {s.unit} · {s.period}
                </p>
                <progress value={s.used} max={s.limit} />
                <small>
                  Conferido:{" "}
                  {new Date(s.checkedAt).toLocaleString("pt-BR", {
                    timeZone: marine.timezone,
                  })}
                </small>
                {s.alert && (
                  <p className="error-banner">
                    Atenção: 80% ou mais da cota informada. Confira o console
                    antes de continuar.
                  </p>
                )}
              </article>
            ))
          ) : (
            <p>
              Uso: a confirmar nos consoles. Nenhum percentual foi estimado.
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              act(async () => {
                await api("/marine/quotas", {
                  method: "POST",
                  body: JSON.stringify({
                    provider,
                    metric,
                    used: Number(used),
                    limit: Number(limit),
                    unit,
                    period,
                  }),
                });
                await load();
              }, "Conferência de cota registrada.");
            }}
          >
            <h4>Registrar leitura do console</h4>
            <div className="form-grid">
              <label>
                Provedor
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                >
                  {["Firebase", "Cloudflare", "Supabase"].map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
              <label>
                Métrica
                <input
                  required
                  value={metric}
                  onChange={(e) => setMetric(e.target.value)}
                  placeholder="Ex.: leituras"
                />
              </label>
              <label>
                Uso observado
                <input
                  required
                  type="number"
                  min="0"
                  value={used}
                  onChange={(e) => setUsed(e.target.value)}
                />
              </label>
              <label>
                Limite do plano
                <input
                  required
                  type="number"
                  min="1"
                  value={limit}
                  onChange={(e) => setLimit(e.target.value)}
                />
              </label>
              <label>
                Unidade
                <input
                  required
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                />
              </label>
              <label>
                Período da medição
                <input
                  required
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  placeholder="Informe o período mostrado pelo console"
                />
              </label>
            </div>
            <button className="primary" disabled={demo}>
              Salvar conferência
            </button>
          </form>
        </>
      )}
    </section>
  );
}
