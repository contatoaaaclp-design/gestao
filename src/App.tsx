import { columnText } from "../shared/columns";
import { ProposalEditor } from "./ProposalEditor";
import {
  ArrowUpRight,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Code2,
  Globe,
  Headphones,
  Inbox,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Shield,
  Star,
  Users,
} from "lucide-react";
import { Fragment, Suspense, lazy, useEffect, useState } from "react";
import {
  type Board,
  type Item,
  type Module,
  overdue,
  percent,
  visibleItems,
} from "../shared/model";
import { BackupReminder } from "./BackupSettings";
import { DevicePushProvider, PushInvitation } from "./DevicePush";
import { configured, useData } from "./data";
import { GlobalSearch } from "./GlobalSearch";
import { CommandPalette } from "./CommandPalette";
import { itemLink, readItemLink } from "./item-link";
import { MarineHub } from "./Marine";
import { useNavigationModules } from "./NavigationSettings";
import { Portfolio } from "./Portfolio";
import { PersonalDashboard } from "./PersonalDashboard";
import { WeeklySummary } from "./WeeklySummary";
import { PwaInstallButton } from "./PwaControls";
import { Avatar, Empty, Modal, Toast, act, dateLabel, emit } from "./ui";
const BoardView = lazy(() =>
  import("./BoardView").then((m) => ({ default: m.BoardView })),
);
const SettingsView = lazy(() =>
  import("./Settings").then((m) => ({ default: m.SettingsView })),
);
const Finance = lazy(() =>
  import("./Finance").then((m) => ({ default: m.Finance })),
);
const ConsolidatedCalendar = lazy(() =>
  import("./ConsolidatedCalendar").then((m) => ({
    default: m.ConsolidatedCalendar,
  })),
);
const products = [
  {
    id: "work" as Module,
    label: "Gestão do trabalho",
    short: "Projetos",
    icon: LayoutGrid,
    color: "#7464ed",
  },
  {
    id: "crm" as Module,
    label: "CRM e vendas",
    short: "Comercial",
    icon: Users,
    color: "#00a882",
  },
  {
    id: "dev" as Module,
    label: "Desenvolvimento",
    short: "Produto",
    icon: Code2,
    color: "#4585ed",
  },
  {
    id: "service" as Module,
    label: "Atendimento",
    short: "Suporte",
    icon: Headphones,
    color: "#df8b53",
  },
];
export default function App() {
  const data = useData();
  const { member, demo, user, loading } = data;
  const [landing, setLanding] = useState(location.pathname === "/");
  useEffect(() => {
    if (location.pathname === "/demo") data.enterDemo();
  }, []);
  if (loading)
    return (
      <div className="loading">
        <img className="logo-symbol" src="/icons/farol-logo.png" alt="" />
        <p>Preparando seu espaço…</p>
      </div>
    );
  if (!member)
    return (
      <>
        <Landing enter={() => setLanding(false)} landing={landing} />
        <Toast />
        {user && (
          <div className="access-error">
            <p>{data.error}</p>
            <button
              className="primary"
              onClick={() =>
                act(async () => {
                  await data.api("/session", { method: "POST" });
                  data.refresh();
                }, "Convite verificado.")
              }
            >
              Verificar convite
            </button>
            <button onClick={() => act(data.logout)}>Sair</button>
          </div>
        )}
      </>
    );
  return (
    <>
      <DevicePushProvider key={member.id}><Workspace /></DevicePushProvider>
      <Toast />
    </>
  );
}
function Landing({ enter, landing }: { enter: () => void; landing: boolean }) {
  const data = useData();
  return (
    <div className="landing">
      <nav>
        <a href="/" className="brand">
          <img className="logo-symbol" src="/icons/farol-logo.png" alt="" />
          farol
          <span className="brand-dot">.</span>
        </a>
        <div className="landing-links">
          <PwaInstallButton />
          <a href="#recursos">Recursos</a>
          <a href="#plataforma">A plataforma</a>
          <button
            className="secondary"
            onClick={() => {
              enter();
              act(data.login);
            }}
          >
            Entrar
          </button>
        </div>
      </nav>
      <section className="hero">
        <div className="eyebrow">
          <span /> SEU TRABALHO, CONECTADO
        </div>
        <h1>
          Grandes ideias.
          <br />
          Um lugar para
          <br />
          <em>fazer acontecer.</em>
        </h1>
        <p>
          Projetos, clientes e pessoas em sintonia.
          <br />
          Sua equipe com clareza para chegar mais longe.
        </p>
        <div className="hero-buttons">
          <button className="primary" onClick={() => act(data.login)}>
            <Globe size={18} /> Entrar com Google
          </button>
          <button className="secondary" onClick={data.enterDemo}>
            Explorar demonstração <ArrowUpRight size={17} />
          </button>
        </div>
        <small>
          {configured
            ? "Acesso exclusivo para membros convidados."
            : "Demonstração local disponível. Configure o Firebase para conectar sua empresa."}
        </small>
        <div className="hero-art" aria-label="Prévia de um quadro de projetos">
          <div className="mini-sidebar">
            <img className="logo-symbol" src="/icons/farol-logo.png" alt="" />
            <div />
            <div />
            <div />
          </div>
          <div className="mini-main">
            <span className="eyebrow">ESPAÇO DE TRABALHO</span>
            <h3>Um plano. Muitas possibilidades.</h3>
            <div className="mini-tabs">
              Visão geral <span>Quadro principal</span> Calendário
            </div>
            {[
              "Planejar o próximo grande passo",
              "Conectar pessoas e ideias",
              "Transformar planos em entregas",
              "Celebrar cada conquista",
            ].map((x, n) => (
              <div className="mini-row" key={x}>
                <Check size={15} />
                <span>{x}</span>
                <i className={"mini-status s" + n}>
                  {
                    ["Concluído", "Em andamento", "Em revisão", "Não iniciado"][
                      n
                    ]
                  }
                </i>
                <Avatar
                  name={
                    [
                      "Ana Martins",
                      "Bruno Costa",
                      "Carla Silva",
                      "Ana Martins",
                    ][n]
                  }
                />
              </div>
            ))}
          </div>
          <div className="floating-card">
            <span className="success-circle">
              <CheckCheck size={22} />
            </span>
            <div>
              <strong>Trabalho em sintonia</strong>
              <small>Mais clareza. Mais possibilidades.</small>
            </div>
          </div>
        </div>
      </section>
      {landing && (
        <>
          <section id="recursos" className="product-section">
            <div className="eyebrow">MENOS DISTÂNCIA ENTRE IDEIA E ENTREGA</div>
            <h2>
              Uma plataforma.
              <br />
              Toda a sua operação.
            </h2>
            <div className="product-cards">
              {products.map((p) => (
                <article key={p.id}>
                  <p.icon size={28} color={p.color} />
                  <h3>{p.label}</h3>
                  <p>
                    {
                      {
                        work: "Organize projetos, prioridades e o trabalho de todos os dias.",
                        crm: "Cuide dos relacionamentos e acompanhe suas oportunidades.",
                        dev: "Conecte o planejamento do produto à próxima entrega.",
                        service:
                          "Centralize solicitações e acompanhe cada resolução.",
                      }[p.id]
                    }
                  </p>
                </article>
              ))}
            </div>
          </section>
          <section id="plataforma" className="platform-section">
            <Layers size={36} />
            <h2>
              Feito para o jeito
              <br />
              que sua equipe trabalha.
            </h2>
            <p>
              Quadros flexíveis, visões conectadas e informações no lugar certo.
            </p>
            <button className="primary" onClick={data.enterDemo}>
              Conhecer a plataforma
            </button>
          </section>
        </>
      )}
      <footer>
        <span className="brand">farol.</span>
        <p>Seu trabalho, conectado.</p>
        <a href="/privacidade">Privacidade</a>
        <span>Uma plataforma interna para sua empresa.</span>
      </footer>
    </div>
  );
}
function Workspace() {
  const data = useData();
  const { state, member, activeBoard, setActiveBoard, demo } = data;
  const { enabled: enabledModules } = useNavigationModules();
  const [commands, setCommands] = useState(false);
  const [createItemRequested, setCreateItemRequested] = useState(false);
  const [density, setDensity] = useState(() => { try { return localStorage.getItem("farol-density") === "compact" ? "compact" : "comfortable"; } catch { return "comfortable"; } });
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setCommands(value => !value); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const [target, setTarget] = useState(() => readItemLink(location.search));
  const [pendingLink, setPendingLink] = useState(
    () => !!readItemLink(location.search),
  );
  function openTarget(b: Board, itemId = "") {
    history.pushState(
      null,
      "",
      itemLink(demo ? "/demo" : "/app", b.id, itemId),
    );
    setTarget({ boardId: b.id, itemId });
    setModule(b.module);
    setActiveBoard(b.id);
    setPage(b.archived ? "archive" : "board");
    setShowSearch(false);
  }
  useEffect(() => {
    const restore = () => {
      setTarget(readItemLink(location.search));
      setPendingLink(true);
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  const [module, setModule] = useState<Module>("work"),
    [page, setPage] = useState("board"),
    [search, setSearch] = useState(""),
    [showSearch, setShowSearch] = useState(false),
    [showBell, setShowBell] = useState(false),
    [create, setCreate] = useState(false),
    [collapsed, setCollapsed] = useState(false),
    [favorites, setFavorites] = useState<string[]>(() =>
      JSON.parse(localStorage.getItem("gestao-favorites") ?? "[]"),
    );
  const boards = state.boards.filter((b) => !b.archived && b.module === module);
  useEffect(() => {
    if (!enabledModules.includes(module)) setModule("work");
  }, [enabledModules.join("|"), module]);
  const board = state.boards.find((b) => b.id === activeBoard);
  useEffect(() => {
    if (pendingLink) return;
    if (page === "archive") return;
    if (!boards.some((b) => b.id === activeBoard))
      setActiveBoard(boards[0]?.id ?? "");
  }, [module, boards.map((b) => b.id).join("|"), page, pendingLink]);
  useEffect(() => {
    if (!pendingLink || data.boardsLoading) return;
    const linkedBoard = state.boards.find((b) => b.id === target?.boardId);
    if (linkedBoard) {
      setModule(linkedBoard.module);
      setActiveBoard(linkedBoard.id);
      setPage(new URLSearchParams(location.search).has("proposal") ? "inbox" : linkedBoard.archived ? "archive" : "board");
    }
    setPendingLink(false);
  }, [pendingLink, target, state.boards, data.boardsLoading]);
  const unavailableTarget =
    target &&
    !pendingLink &&
    !data.boardsLoading &&
    !state.boards.some((b) => b.id === target.boardId);
  const product = products.find((p) => p.id === module)!;
  const toggleFavorite = (id: string) => {
    const v = favorites.includes(id)
      ? favorites.filter((x) => x !== id)
      : [...favorites, id];
    setFavorites(v);
    localStorage.setItem("gestao-favorites", JSON.stringify(v));
  };
  const unread =
    state.notifications.filter((n) => !n.read).length + state.proposals.length;
  return (
    <div className={"workspace " + (collapsed ? "collapsed" : "")} data-density={density}>
      {commands && <CommandPalette close={() => setCommands(false)} openBoard={openTarget} navigate={page => setPage(page)} search={() => setShowSearch(true)} create={() => { if (board) { setPage("board"); setCreateItemRequested(true); } }} />}
      <aside className="sidebar">
        <a href="/" className="brand">
          <img className="logo-symbol" src="/icons/farol-logo.png" alt="" />
          {!collapsed && (
            <>
              farol<span className="brand-dot">.</span>
            </>
          )}
        </a>
        <button
          className="organization"
          onClick={() => setCollapsed(!collapsed)}
        >
          <span className="org-icon">G</span>
          {!collapsed && (
            <>
              <span>
                <strong>AAACLP</strong>
                <small>Espaço de trabalho</small>
              </span>
              <ChevronDown size={16} />
            </>
          )}
        </button>
        <div className="nav-main">
          <button onClick={() => setCommands(true)} aria-label="Comandos Ctrl K"><Search size={19} /><span>Comandos <kbd aria-hidden="true">Ctrl K</kbd></span></button>
          <button aria-label={density === "compact" ? "Modo confortável" : "Modo compacto"} onClick={() => { const next = density === "compact" ? "comfortable" : "compact"; setDensity(next); try { localStorage.setItem("farol-density", next); } catch {} }}><Layers size={19} /><span>{density === "compact" ? "Modo confortável" : "Modo compacto"}</span></button>
          <button
            aria-label="Calendário consolidado"
            className={page === "calendar" ? "selected" : ""}
            onClick={() => setPage("calendar")}
          >
            <CalendarDays size={19} />
            <span>Calendário</span>
          </button>
          <button
            aria-label="Visão geral"
            onClick={() => {
              setPage("overview");
            }}
            className={page === "overview" ? "selected" : ""}
          >
            <LayoutDashboard size={19} />
            <span>Visão geral</span>
          </button>
          <button
            aria-label={demo ? "Meu trabalho" : "Minhas demandas"}
            className={page === "mine" ? "selected" : ""}
            onClick={() => setPage("mine")}
          >
            <CheckCheck size={19} />
            <span>{demo ? "Meu trabalho" : "Minhas demandas"}</span>
          </button>
          <button
            aria-label={`Caixa de entrada${unread > 0 ? ` ${unread}` : ""}`}
            onClick={() => {
              setPage("inbox");
            }}
            className={page === "inbox" ? "selected" : ""}
          >
            <Inbox size={19} />
            <span>Caixa de entrada</span>
            {unread > 0 && <> <i>{unread}</i></>}
          </button>
        </div>
        <div className="nav-label">PLATAFORMA</div>
        <div className="product-nav">
          {products
            .filter((p) => enabledModules.includes(p.id))
            .map((p) => (
              <button
                key={p.id}
                aria-label={p.label}
                className={module === p.id ? "active" : ""}
                onClick={() => {
                  setModule(p.id);
                  setPage("board");
                }}
              >
                <p.icon size={19} style={{ color: p.color }} />
                <span>{p.label}</span>
                {module === p.id && <ChevronDown size={14} />}
              </button>
            ))}
        </div>
        <div className="nav-label workspace-label">
          SEUS QUADROS{" "}
          <button aria-label="Criar quadro" onClick={() => setCreate(true)}>
            <Plus size={16} />
          </button>
        </div>
        <div className="board-nav">
          {[...boards]
            .sort((a, b) =>
              (a.workspace + (a.folder ?? "")).localeCompare(
                b.workspace + (b.folder ?? ""),
              ),
            )
            .map((b, n, list) => (
              <Fragment key={b.id}>
                {(n === 0 ||
                  list[n - 1].workspace !== b.workspace ||
                  list[n - 1].folder !== b.folder) && (
                  <div className="folder-nav">
                    {b.workspace}
                    {b.folder ? " / " + b.folder : ""}
                  </div>
                )}
                <button
                  key={b.id}
                  className={
                    activeBoard === b.id && page === "board" ? "selected" : ""
                  }
                  onClick={() => {
                    setActiveBoard(b.id);
                    setPage("board");
                  }}
                >
                  <span className="board-dot" style={{ background: b.color }} />
                  <span>{b.name}</span>
                  {favorites.includes(b.id) && (
                    <Star size={13} fill="#e8ba59" color="#e8ba59" />
                  )}
                </button>
              </Fragment>
            ))}
          <button className="new-board" onClick={() => setCreate(true)}>
            <Plus size={16} />
            <span>Adicionar quadro</span>
          </button>
        </div>
        <div className="sidebar-bottom">
          <div className="team-note">
            <span>UM ESPAÇO PARA CRESCER</span>
            <p>
              O próximo grande passo
              <br />
              começa com sua equipe.
            </p>
            <Layers size={34} />
          </div>
          <button
            aria-label="Configurações"
            onClick={() => setPage("settings")}
            className={page === "settings" ? "selected" : ""}
          >
            <Settings size={19} />
            <span>Configurações</span>
          </button>
          <button
            aria-label={
              collapsed
                ? "Expandir menu de navegação"
                : "Recolher menu de navegação"
            }
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? (
              <PanelLeftOpen size={19} />
            ) : (
              <PanelLeftClose size={19} />
            )}
            <span>Recolher menu</span>
          </button>
          <button aria-label="Sair" onClick={() => act(data.logout)}>
            <LogOut size={19} />
            <span>Sair</span>
          </button>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="breadcrumb">
            <BriefcaseBusiness size={17} />
            <span>AAACLP</span>
            <ChevronRight size={14} />
            <span>{product.short}</span>
          </div>
          <div className="top-actions">
            <PwaInstallButton />
            <button
              className="icon topbar-create"
              aria-label="Criar quadro"
              onClick={() => setCreate(true)}
            >
              <Plus size={19} />
            </button>
            <button
              className="search-trigger"
              aria-label="Buscar na plataforma"
              onClick={() => setShowSearch(true)}
            >
              <Search size={17} />
              <span>Buscar na plataforma</span>
              <kbd>⌕</kbd>
            </button>
            <button
              className="icon notification-trigger"
              onClick={() => setShowBell(!showBell)}
              aria-label="Notificações"
            >
              <Bell size={20} />
              {unread > 0 && <span />}
            </button>
            <span className="separator" />
            <Avatar name={member!.name} size={33} />
          </div>
        </header>
        {demo && (
          <div className="demo-bar">
            <span>
              <Shield size={14} /> Demonstração local · dados de exemplo salvos
              neste navegador
            </span>
            <button onClick={() => setPage("settings")}>
              Conectar minha empresa <ChevronRight size={13} />
            </button>
          </div>
        )}
        {data.error && (
          <div className="error-banner" role="alert">
            {data.error}
          </div>
        )}
        <div className="mobile-board-picker">
          <label>
            Quadro
            <select
              aria-label="Selecionar quadro"
              value={activeBoard}
              onChange={(e) => {
                setActiveBoard(e.target.value);
                setPage("board");
              }}
            >
              {boards.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="page-content">
          <PushInvitation />
          <Suspense fallback={<p role="status">Carregando tela…</p>}>
            <BackupReminder />
            {unavailableTarget ? (
              <div role="alert">
                <p>
                  Este quadro está indisponível ou sua conta não tem acesso a
                  ele.
                </p>
                <button
                  className="secondary"
                  onClick={() => {
                    setTarget(null);
                    history.replaceState(null, "", demo ? "/demo" : "/app");
                    setPage("board");
                  }}
                >
                  Abrir meus quadros
                </button>
              </div>
            ) : page === "board" || page === "archive" ? (
              board?.accessPolicy === "mesa" &&
              board.id.endsWith("-financeiro") ? (
                <Finance key={board.id} board={board} />
              ) : board ? (
                <BoardView
                  key={board.id}
                  board={board}
                  itemId={target?.boardId === board.id ? target.itemId : ""}
                  openItem={(id) => openTarget(board, id ?? "")}
                  favorite={favorites.includes(board.id)}
                  toggleFavorite={() => toggleFavorite(board.id)}
                  createRequested={createItemRequested}
                  consumeCreate={() => setCreateItemRequested(false)}
                />
              ) : (
                <Empty title="Seu espaço começa aqui">
                  <button className="primary" onClick={() => setCreate(true)}>
                    Criar primeiro quadro
                  </button>
                </Empty>
              )
            ) : page === "calendar" ? (
              <ConsolidatedCalendar open={openTarget} />
            ) : page === "settings" ? (
              <SettingsView
                openBoard={(b) => {
                  setModule(b.module);
                  setActiveBoard(b.id);
                  setPage("archive");
                }}
              />
            ) : page === "inbox" ? (
              <InboxView open={openTarget} />
            ) : page === "mine" ? (
              <>
                {demo && (
                  <PageTitle
                    eyebrow="UM PASSO DE CADA VEZ"
                    title="Meu trabalho"
                    description="Suas prioridades, em um só lugar."
                  />
                )}
                {demo ? (
                  <MyWork />
                ) : (
                  <MarineHub
                    mine
                    open={(b) => {
                      setModule(b.module);
                      setActiveBoard(b.id);
                      setPage("board");
                    }}
                  />
                )}
              </>
            ) : (
              <>
                <PageTitle
                  eyebrow="SEU DIA COM MAIS CLAREZA"
                  title={`Olá, ${member!.name.split(" ")[0]} ☀`}
                  description="Vamos transformar seus planos em progresso."
                />
                <Overview
                  open={(b) => {
                    setModule(b.module);
                    setActiveBoard(b.id);
                    setPage("board");
                  }}
                />
              </>
            )}
          </Suspense>
        </div>
        <footer className="app-footer">
          <span>
            farol<span className="brand-dot">.</span>
          </span>
          <span>Espaço para boas ideias. Clareza para grandes entregas.</span>
          <span>
            <span className="online-dot" />
            {demo ? "Ambiente de demonstração" : "Conectado ao Firebase"}
          </span>
        </footer>
      </main>
      {create && (
        <CreateBoard
          module={module}
          close={() => setCreate(false)}
          created={(b) => {
            setActiveBoard(b.id);
            setPage("board");
          }}
        />
      )}
      {showSearch && (
        <Modal title="Buscar na plataforma" close={() => setShowSearch(false)}>
          {!demo ? (
            <GlobalSearch open={openTarget} />
          ) : (
            <div className="modal-body">
              <div className="search-box">
                <Search size={18} />
                <input
                  autoFocus
                  placeholder="Nome de um quadro ou tarefa carregada…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              {state.boards
                .filter((b) =>
                  b.name.toLowerCase().includes(search.toLowerCase()),
                )
                .map((b) => (
                  <button
                    className="search-result"
                    key={b.id}
                    onClick={() => {
                      setModule(b.module);
                      setActiveBoard(b.id);
                      setPage("board");
                      setShowSearch(false);
                    }}
                  >
                    <LayoutGrid size={18} />
                    {b.name}
                    <ChevronRight size={15} />
                  </button>
                ))}
              {state.items
                .filter(
                  (i) =>
                    !i.deleted &&
                    (i.name + " " + (state.boards.find(b => b.id === i.boardId)?.columns ?? []).map(c => columnText(c, i.values[c.id])).join(" ")).toLowerCase().includes(search.toLowerCase()),
                )
                .slice(0, 20)
                .map((i) => (
                  <button
                    className="search-result"
                    key={i.id}
                    onClick={() => {
                      const b = state.boards.find((b) => b.id === i.boardId);
                      if (b) {
                        openTarget(b, i.id);
                      }
                    }}
                  >
                    <CheckCheck size={18} />
                    {i.name}
                  </button>
                ))}
              <small>
                A busca de tarefas cobre os itens carregados do quadro atual.
              </small>
            </div>
          )}
        </Modal>
      )}
      {showBell && (
        <div className="notification-popover">
          <header>
            <strong>Caixa de entrada</strong>
            <button
              onClick={() => {
                setPage("inbox");
                setShowBell(false);
              }}
            >
              Ver todas
            </button>
          </header>
          {state.notifications.slice(0, 5).map((n) => (
            <p key={n.id}>{n.text}</p>
          ))}
          {state.proposals.length > 0 && (
            <p>
              {state.proposals.length} proposta(s) aguardando sua
              confirmação.
            </p>
          )}
          {!unread && <p>Tudo em dia. Novidades aparecem por aqui.</p>}
        </div>
      )}
    </div>
  );
}
function PageTitle({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="page-title">
      <div className="eyebrow">{eyebrow}</div>
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
  );
}
function Overview({ open }: { open: (b: Board) => void }) {
  const { state, demo } = useData();
  if (!demo) return <><MarineHub open={open} /><PersonalDashboard /><WeeklySummary /></>;
  const items = visibleItems(state.items);
  return (
    <>
      <div className="stat-grid">
        {[
          {
            label: "Itens acompanhados",
            value: items.length,
            color: "#7464ed",
            note: "No conjunto carregado",
          },
          {
            label: "Em andamento",
            value: items.filter((i) => i.status === "Em andamento").length,
            color: "#4585ed",
            note: "Ideias em movimento",
          },
          {
            label: "Feitos",
            value: items.filter((i) => i.status === "Feito").length,
            color: "#00a882",
            note: `${percent(items)}% do trabalho carregado`,
          },
          {
            label: "Precisam de atenção",
            value: items.filter((i) => overdue(i) || i.status === "Bloqueado")
              .length,
            color: "#df8b53",
            note: "Prazos ou impedimentos",
          },
        ].map((s) => (
          <article className="stat-card" key={s.label}>
            <div>
              <span className="stat-dot" style={{ background: s.color }} />
              {s.label}
            </div>
            <strong>{s.value}</strong>
            <small>{s.note}</small>
          </article>
        ))}
      </div>
      {!demo && (
        <p className="hint">
          Os indicadores locais consideram o quadro carregado. O painel do
          quadro calcula os dados dessa seleção.
        </p>
      )}
      <div className="section-heading">
        <h2>Seus espaços de trabalho</h2>
        <span>{state.boards.length} quadros conectados</span>
      </div>
      <div className="overview-boards">
        {state.boards
          .filter((b) => !b.archived)
          .map((b) => (
            <button key={b.id} onClick={() => open(b)}>
              <span
                className="board-card-icon"
                style={{ background: b.color + "18", color: b.color }}
              >
                <LayoutGrid size={25} />
              </span>
              <h3>{b.name}</h3>
              <p>{b.description}</p>
              <div>
                <span>{products.find((p) => p.id === b.module)?.label}</span>
                <ChevronRight size={17} />
              </div>
            </button>
          ))}
      </div>
      <PersonalDashboard />
      <WeeklySummary />
      <Portfolio />
    </>
  );
}
function MyWork() {
  const { state, member, api, demo } = useData();
  const [remote, setRemote] = useState<Item[]>([]),
    [loading, setLoading] = useState(false);
  async function load() {
    if (demo) return;
    setLoading(true);
    try {
      const result: Item[] = [];
      for (const board of state.boards.filter((b) => !b.archived)) {
        const page = await api<{ items: Item[] }>(
          `/boards/${board.id}/assigned`,
        );
        result.push(...page.items);
      }
      setRemote(result);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    act(load);
  }, [demo, member?.id, state.boards.length]);
  const items = visibleItems(demo ? state.items : remote)
    .filter((i) => i.owner === member?.id)
    .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
  return (
    <>
      <button
        className="secondary small"
        disabled={loading}
        onClick={() => act(load)}
      >
        {loading ? "Atualizando…" : "Atualizar minhas tarefas"}
      </button>
      {items.length ? (
        <div className="my-work">
          {items.map((i) => (
            <article key={i.id}>
              <span
                className={"status-dot status-" + i.status.replaceAll(" ", "-")}
              />
              <div>
                <strong>{i.name}</strong>
                <small>
                  {state.boards.find((b) => b.id === i.boardId)?.name}
                </small>
              </div>
              <span className="status-text">{i.status}</span>
              <span>{dateLabel(i.due)}</span>
            </article>
          ))}
          <p className="hint">
            Exibindo suas tarefas dos quadros acessíveis. Limite de 1.000
            tarefas por quadro nesta consulta.
          </p>
        </div>
      ) : (
        <Empty
          title={
            loading ? "Consultando suas tarefas…" : "Nenhuma tarefa atribuída"
          }
        />
      )}
    </>
  );
}
function InboxView({ open }: { open: (board: Board, itemId?: string) => void }) {
  const { state, put, api, demo } = useData();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<import("../shared/model").Proposal | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("proposal");
    if (id) document.getElementById(`proposal-${id}`)?.scrollIntoView({ block: "center" });
  }, [state.proposals]);
  const fieldLabels: Record<string, string> = {
    group: "Grupo atual", newName: "Nome do grupo",
    name: "Nome",
    description: "Descrição",
    status: "Status",
    priority: "Prioridade",
    owner: "Responsável",
    due: "Prazo",
    text: "Comentário",
    department: "Diretoria",
    responsiblePerson: "Pessoa responsável",
    values: "Notas e link",
  };
  const showValue = (key: string, value: unknown): string =>
    key === "owner"
      ? (state.members.find((m) => m.id === value)?.name ?? "a confirmar")
      : key === "due" && value
        ? dateLabel(String(value))
        : value && typeof value === "object"
          ? Object.entries(value)
              .map(
                ([k, v]) =>
                  `${k === "notes" ? "Notas" : k === "link" ? "Link" : k}: ${String(v ?? "a confirmar")}`,
              )
              .join("; ")
          : String(value ?? "a confirmar");

  return (
    <>
      <PageTitle
        eyebrow="FIQUE POR DENTRO"
        title="Caixa de entrada"
        description="Atualizações da equipe e ações do Muse para revisar."
      />
      {editing && <ProposalEditor proposal={editing} close={() => setEditing(null)} />}
      {state.proposals.map((p) => (
        <article className="proposal" key={p.id} id={`proposal-${p.id}`}>
          <span className="tag">{p.source === "farol" ? "TRANSFERÊNCIA" : "MUSE"} · AGUARDA CONFIRMAÇÃO</span>
          <h3>
            {p.action === "create"
              ? "Criar tarefa"
              : p.action === "archive" ? "Arquivar tarefa" : p.action === "rename_group" ? "Renomear grupo" : p.action === "comment"
                ? "Adicionar comentário"
                : "Atualizar tarefa"}
          </h3>
          <p className="hint">
            {p.boardName ?? state.boards.find((b) => b.id === p.boardId)?.name}{" "}
            ·{" "}
            {p.itemName ??
              state.items.find((i) => i.id === p.itemId)?.name ??
              "Novo item"}
          </p>
          <p className="hint">
            {p.credentialName ?? "Muse"} ·{" "}
            {new Date(p.createdAt).toLocaleString("pt-BR", {
              timeZone: "America/Sao_Paulo",
            })}
            {" · Válida até "}{new Date(Date.parse(p.createdAt) + 7 * 86400000).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}
          </p>
          {p.before && (
            <table className="proposal-diff">
              <thead>
                <tr>
                  <th>Campo</th>
                  <th>Antes</th>
                  <th>Depois</th>
                </tr>
              </thead>
              <tbody>
                {Object.keys(p.payload).map((key) => (
                  <tr key={key}>
                    <td>{fieldLabels[key] ?? "Campo"}</td>
                    <td>{showValue(key, p.before?.[key])}</td>
                    <td>{showValue(key, p.after?.[key] ?? p.payload[key])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <dl className="proposal-fields">
            {Object.entries(p.payload).map(([key, value]) => (
              <div key={key}>
                <dt>{fieldLabels[key] ?? "Campo"}</dt>
                <dd>{showValue(key, value)}</dd>
              </div>
            ))}
          </dl>
          {errors[p.id] && <p role="alert">{errors[p.id]}</p>}
          <div>
            <button
              className="primary"
              onClick={() =>
                act(async () => {
                  setErrors(old => ({ ...old, [p.id]: "" }));
                  try {
                    let allowDuplicate = false;
                    if (!demo && p.action === "create") {
                      const preview = await api<{ duplicateWarning?: { count: number; checked: boolean; message: string | null } }>(`/proposals/${p.id}`);
                      const warning = preview.duplicateWarning;
                      if (warning && (warning.count || !warning.checked)) {
                        if (!window.confirm(`${warning.message}\n\nDeseja confirmar a criação mesmo assim?`)) { emit("Proposta mantida pendente."); return; }
                        allowDuplicate = true;
                      }
                    }
                    const result = await api<{ state: string; itemId?: string }>(
                      `/proposals/${p.id}/approve`,
                      { method: "POST", body: JSON.stringify({ allowDuplicate }) },
                    );
                    if (result.state !== "approved")
                      throw Error(
                        "A proposta não foi executada. Estado atual: " + result.state,
                      );
                    const board = state.boards.find(b => b.id === p.boardId);
                    if (board) open(board, p.action === "rename_group" || p.action === "archive" ? "" : result.itemId ?? p.itemId);
                    emit("Ação aprovada e executada.");
                  } catch (error) {
                    setErrors(old => ({ ...old, [p.id]: error instanceof Error ? error.message : "Não foi possível confirmar. Tente novamente." }));
                    throw error;
                  }
                })
              }
            >
              Confirmar alteração
            </button>
            {["create", "update"].includes(p.action) && p.source !== "farol" && <button className="secondary" disabled={demo} onClick={() => setEditing(p)}>Editar proposta</button>}
            <button
              className="secondary"
              onClick={() =>
                act(
                  () => api(`/proposals/${p.id}/reject`, { method: "POST" }),
                  "Proposta rejeitada.",
                )
              }
            >
              Rejeitar
            </button>
          </div>
        </article>
      ))}
      {state.notifications.map((n) => (
        <button
          className={"notification-row " + (!n.read ? "unread" : "")}
          key={n.id}
          onClick={() => act(() => put("notifications", { ...n, read: true }))}
        >
          <Bell size={18} />
          <span>
            {n.text}
            <small>
              {new Date(n.createdAt).toLocaleString("pt-BR", {
                timeZone: "America/Sao_Paulo",
              })}
            </small>
          </span>
          {!n.read && <span className="online-dot" />}
        </button>
      ))}
      {!state.notifications.length && !state.proposals.length && (
        <Empty title="Tudo em dia">
          As notificações e solicitações de confirmação aparecerão aqui.
        </Empty>
      )}
      {demo && (
        <p className="hint">
          Conecte o Firebase e o Muse para receber propostas reais.
        </p>
      )}
    </>
  );
}
function CreateBoard({
  module,
  close,
  created,
}: {
  module: Module;
  close: () => void;
  created: (b: Board) => void;
}) {
  const { put, member, state } = useData();
  const [name, setName] = useState(""),
    [description, setDescription] = useState(""),
    [visibility, setVisibility] = useState<"team" | "private">("team"),
    [busy, setBusy] = useState(false),
    [template, setTemplate] = useState("module"),
    [sourceId, setSourceId] = useState(""),
    [workspace, setWorkspace] = useState("Operações"),
    [folder, setFolder] = useState("");
  return (
    <Modal title="Criar um quadro" close={close}>
      <form
        className="modal-body"
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          act(async () => {
            const now = new Date().toISOString();
            const b: Board = {
              id: crypto.randomUUID(),
              name: name.trim(),
              description,
              module,
              color: products.find((p) => p.id === module)!.color,
              workspace,
              folder,
              groups:
                module === "crm"
                  ? [
                      "Novos leads",
                      "Qualificação",
                      "Proposta",
                      "Negociação",
                      "Ganhos",
                    ]
                  : module === "dev"
                    ? ["Backlog", "Sprint atual", "Releases"]
                    : module === "service"
                      ? ["Novos tickets", "Em atendimento", "Resolvidos"]
                      : ["Esta semana", "Próximos passos", "Feitos"],
              columns:
                module === "crm"
                  ? [
                      { id: "empresa", name: "Empresa", type: "text" },
                      { id: "valor", name: "Valor (R$)", type: "number" },
                      {
                        id: "chance",
                        name: "Probabilidade (%)",
                        type: "number",
                      },
                    ]
                  : [],
              visibility,
              memberIds: [member!.id],
              createdAt: now,
              updatedAt: now,
            };
            if (template === "blank") {
              b.groups = ["Novos"];
              b.columns = [];
            }
            if (template === "copy") {
              const source = state.boards.find((s) => s.id === sourceId);
              if (!source) throw Error("Escolha o quadro de origem.");
              b.groups = [...source.groups];
              b.columns = structuredClone(source.columns);
              b.color = source.color;
            }
            await put("boards", b);
            created(b);
            close();
          }).finally(() => setBusy(false));
        }}
      >
        <label>
          Nome do quadro
          <input
            required
            maxLength={120}
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Planejamento da equipe"
          />
        </label>
        <label>
          Descrição
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="O que sua equipe vai organizar aqui?"
          />
        </label>
        <div className="form-grid">
          <label>
            Espaço de trabalho
            <input
              required
              value={workspace}
              onChange={(e) => setWorkspace(e.target.value)}
              maxLength={120}
            />
          </label>
          <label>
            Pasta
            <input
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
              maxLength={120}
              placeholder="Opcional"
            />
          </label>
        </div>
        <label>
          Modelo
          <select
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
          >
            <option value="module">
              Modelo de {products.find((p) => p.id === module)?.short}
            </option>
            <option value="blank">Quadro em branco</option>
            <option value="copy">Copiar estrutura de outro quadro</option>
          </select>
        </label>
        {template === "copy" && (
          <label>
            Quadro de origem
            <select
              required
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
            >
              <option value="">Selecione</option>
              {state.boards
                .filter((b) => !b.archived)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
            </select>
            <small>
              Somente a estrutura será copiada. Os itens permanecem no quadro
              original.
            </small>
          </label>
        )}
        <label>
          Visibilidade
          <select
            value={visibility}
            onChange={(e) =>
              setVisibility(e.target.value as "team" | "private")
            }
          >
            <option value="team">Toda a equipe</option>
            <option value="private">
              Privado — somente membros selecionados
            </option>
          </select>
        </label>
        <div className="modal-actions">
          <button type="button" className="secondary" onClick={close}>
            Cancelar
          </button>
          <button className="primary" disabled={busy || !name.trim()}>
            {busy ? "Criando…" : "Criar quadro"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
