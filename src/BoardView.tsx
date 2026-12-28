import { choices, columnText, parseColumnCsv, validateColumnValues } from "../shared/columns";
import { PublicFormSettings } from "./PublicFormSettings";
import { AutomationRecipe } from "./AutomationRecipe";
import { BatchEditor } from "./BatchEditor";
import { SavedViews } from "./SavedViews";
import { ItemCards } from "./ItemCards";
import { CalendarQueue } from "./CalendarQueue";
import { CalendarBatch } from "./CalendarBatch";
import { GuestViews } from "./GuestViews";
import{EventOperations}from"./EventOperations";
import{ProductOperations}from"./ProductOperations";
import{InstitutionalOperations}from"./InstitutionalOperations";
import { automationActionLabels, automationTriggerLabels } from "../shared/automations";
import {
  Archive,
  ArrowDownUp,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronRight,
  Columns3,
  Copy,
  Download,
  FileText,
  Filter,
  GanttChart,
  Link,
  MoreHorizontal,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Table2,
  Upload,
  Users,
  Zap,
} from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  type Board,
  canEditBoard,
  canEditItem,
  type Column,
  csv,
  type Item,
  newItem,
  overdue,
  parseCsv,
  percent,
  priorities,
  type Priority,
  type Status,
  statuses,
  visibleItems,
} from "../shared/model";
import { ItemDialog } from "./ItemDialog";
import { TemplatesPanel } from "./Marine";
import { exportBackup } from "./backup";
import { Calendar } from "./board/Calendar";
import { useData } from "./data";
import { act, Avatar, dateLabel, download, emit, Empty, Modal } from "./ui";
const Table = lazy(() =>
  import("./board/Table").then((m) => ({ default: m.Table })),
);
const Kanban = lazy(() =>
  import("./board/Kanban").then((m) => ({ default: m.Kanban })),
);
const Gantt = lazy(() =>
  import("./board/Gantt").then((m) => ({ default: m.Gantt })),
);
const Dashboard = lazy(() =>
  import("./board/Dashboard").then((m) => ({ default: m.Dashboard })),
);
const Workload = lazy(() =>
  import("./board/Workload").then((m) => ({ default: m.Workload })),
);
const Documents = lazy(() =>
  import("./Documents").then((m) => ({ default: m.Documents })),
);
type View =
  | "table"
  | "cards"
  | "kanban"
  | "calendar"
  | "gantt"
  | "dashboard"
  | "workload"
  | "docs"
  | "templates";
const tabs: { id: View; name: string; icon: typeof Table2 }[] = [
  { id: "table", name: "Quadro principal", icon: Table2 },
  { id: "cards", name: "Cartões", icon: Columns3 },
  { id: "kanban", name: "Kanban", icon: Columns3 },
  { id: "calendar", name: "Calendário", icon: CalendarDays },
  { id: "gantt", name: "Gantt", icon: GanttChart },
  { id: "dashboard", name: "Painel", icon: ChartNoAxesCombined },
  { id: "workload", name: "Carga de trabalho", icon: Users },
  { id: "templates", name: "Modelos", icon: Copy },
  { id: "docs", name: "Documentos", icon: FileText },
];

export function BoardView({
  board: currentBoard,
  favorite,
  toggleFavorite,
  itemId,
  openItem,
  createRequested = false,
  consumeCreate,
}: {
  board: Board;
  favorite: boolean;
  toggleFavorite: () => void;
  itemId: string;
  openItem: (id: string | null) => void;
  createRequested?: boolean;
  consumeCreate?: () => void;
}) {
  const { state, put, member, itemsLoading, itemsError, refresh, demo, api } =
    useData();
  const board = navigator.onLine ? currentBoard : { ...currentBoard, readOnly: true };
  const detail = itemId || null,
    setDetail = openItem;
  const [view, setView] = useState<View>("table"),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState(""),
    [owner, setOwner] = useState(""),
    [sort, setSort] = useState("created"),
    [showFilters, setShowFilters] = useState(false),
    [selected, setSelected] = useState<string[]>([]),
    [add, setAdd] = useState(false),
    [column, setColumn] = useState(false),
    [automation, setAutomation] = useState(false),
    [settings, setSettings] = useState(false),
    [collapsed, setCollapsed] = useState<string[]>([]),
    [groupName, setGroupName] = useState(""),
    [addingGroup, setAddingGroup] = useState(false),
    [trash, setTrash] = useState(false),
    [formUrl, setFormUrl] = useState(""),
    [categoryFilters, setCategoryFilters] = useState<Record<string, string>>({}),
    [groupBy, setGroupBy] = useState("group");
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`gestao-view-${member!.id}-${board.id}`);
      if (raw) {
        const saved = JSON.parse(raw);
        setView(saved.view ?? "table");
        setFilter(saved.filter ?? "");
        setOwner(saved.owner ?? "");
        setSort(saved.sort ?? "created");
        setGroupBy(saved.groupBy ?? "group");
      } else {
        setView("table");
        setFilter("");
        setOwner("");
        setSort("created");
        setGroupBy("group");
      }
      setSearch("");
      setSelected([]);
      const params = new URLSearchParams(location.search);
      const linkedGroup = params.get("board") === board.id ? params.get("group") : null;
      if (linkedGroup && board.groups.includes(linkedGroup)) {
        setView("table"); setGroupBy("group"); setCollapsed([]);
      }
    } catch {}
  }, [board.id]);
  useEffect(() => {
    const group = new URLSearchParams(location.search).get("group");
    if (!group || view !== "table") return;
    const targetId = `group-${encodeURIComponent(group)}`;
    const scroll = () => {
      const element = document.getElementById(targetId);
      if (!element) return false;
      element.scrollIntoView({ block: "start" }); return true;
    };
    if (scroll()) return;
    const observer = new MutationObserver(() => { if (scroll()) observer.disconnect(); });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [board.id, view]);
  const file = useRef<HTMLInputElement>(null);
  const [guestViews, setGuestViews] = useState(false);
  const [batch, setBatch] = useState<Partial<Item> | null>(null);
  const [calendarBatch, setCalendarBatch] = useState(false);
  useEffect(() => { if (createRequested) { setAdd(true); consumeCreate?.(); } }, [createRequested]);
  const all = state.items.filter((i) => i.boardId === board.id);
  let items = (
    trash ? all.filter((i) => i.deleted || i.archived) : visibleItems(all)
  ).filter(
    (i) =>
      (i.name + " " + board.columns.map(c => columnText(c, i.values[c.id])).join(" ")).toLowerCase().includes(search.toLowerCase()) &&
      board.columns.every(c => !categoryFilters[c.id] || choices(c, i.values[c.id]).includes(categoryFilters[c.id])) &&
      (!filter || i.status === filter) &&
      (!owner || i.owner === owner),
  );
  items = [...items].sort((a, b) =>
    sort === "due"
      ? (a.due || "9999").localeCompare(b.due || "9999")
      : sort === "priority"
        ? priorities.indexOf(b.priority) - priorities.indexOf(a.priority)
        : a.createdAt.localeCompare(b.createdAt),
  );
  const active = visibleItems(all);
  const categoryGroup = board.columns.find(c => c.id === groupBy && c.type === "select");
  const grouping = categoryGroup ? [...(categoryGroup.options ?? []).map(o => o.name), ""] :
    groupBy === "status"
      ? [...statuses]
      : groupBy === "owner"
        ? ["Não atribuído", ...state.members.map((m) => m.name)]
        : [...new Set([...board.groups, ...items.map((i) => i.group)])];
  const groupOf = (i: Item) => categoryGroup ? String(i.values[categoryGroup.id] || "") :
    groupBy === "status"
      ? i.status
      : groupBy === "owner"
        ? (state.members.find((m) => m.id === i.owner)?.name ?? "Não atribuído")
        : i.group;
  async function groupedAdd(name: string, group: string) {
    const i = await addItem(
      name,
      groupBy === "group" ? group : board.groups[0],
    );
    if (categoryGroup) await update(i, { values: { ...i.values, [categoryGroup.id]: group } });
    if (groupBy === "status") await update(i, { status: group as Status });
    if (groupBy === "owner")
      await update(i, {
        owner: state.members.find((m) => m.name === group)?.id ?? "",
      });
    return i;
  }
  async function update(item: Item, patch: Partial<Item>) {
    if (!canEditItem(board, item, member!))
      throw Error("Esta demanda está em modo de leitura para sua diretoria.");
    await put("items", {
      ...item,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  }
  const addItem = async (name: string, group = board.groups[0]) => {
    const i = newItem(board.id, name, group);
    i.department = board.department ?? member?.department ?? "";
    if (board.module === "service") i.slaHours = 24;
    await put("items", i);
    return i;
  };
  const exportCsv = async () => {
    let exportItems = items;
    if (!demo) {
      exportItems = [];
      let pageToken = "";
      do {
        const page = await api<{ items: Item[]; nextPageToken?: string }>(
          `/export?boardId=${board.id}&kind=items` +
            (pageToken ? "&pageToken=" + encodeURIComponent(pageToken) : ""),
        );
        exportItems.push(...page.items.filter(item=>!item.managedRecord));
        pageToken = page.nextPageToken ?? "";
      } while (pageToken);
    }
    download(
      `${board.name}.csv`,
      csv([
        [
          "Nome",
          "Grupo",
          "Status",
          "Prioridade",
          "Responsável",
          "Início",
          "Prazo",
          "Descrição",
          "Estimativa",
          "Minutos",
          "Diretoria",
          "Pessoa responsável",
          ...board.columns.map((c) => c.name),
        ],
        ...exportItems.map((i) => [
          i.name,
          i.group,
          i.status,
          i.priority,
          state.members.find((m) => m.id === i.owner)?.email ?? i.owner,
          i.start,
          i.due,
          i.description,
          String(i.estimate),
          String(i.minutes),
          i.department ?? "",
          i.responsiblePerson ?? "",
          ...board.columns.map((c) => String(i.values[c.id] ?? "")),
        ]),
      ]),
      "text/csv;charset=utf-8",
    );
  };
  async function importCsv(f: File) {
    const rows = parseCsv(await f.text());
    if (rows[0]?.[0] !== "Nome")
      throw Error("Use o CSV exportado pelo Farol, com a coluna Nome.");
    if (rows.length > 501) throw Error("Importe até 500 itens por arquivo.");
    let count = 0;
    for (const row of rows.slice(1).filter((r) => r[0]?.trim())) {
      const i = newItem(
        board.id,
        row[0],
        board.groups.includes(row[1]) ? row[1] : board.groups[0],
      );
      i.status = statuses.includes(row[2] as Status)
        ? (row[2] as Status)
        : i.status;
      i.priority = priorities.includes(row[3] as Priority)
        ? (row[3] as Priority)
        : i.priority;
      i.owner = state.members.find((m) => m.email === row[4])?.id ?? "";
      i.start = /^\d{4}-\d{2}-\d{2}$/.test(row[5]) ? row[5] : "";
      i.due = /^\d{4}-\d{2}-\d{2}$/.test(row[6]) ? row[6] : "";
      i.description = row[7] ?? "";
      i.estimate = Math.max(0, Number(row[8]) || 0);
      i.minutes = Math.max(0, Number(row[9]) || 0);
      const deptIndex = rows[0].indexOf("Diretoria"),
        personIndex = rows[0].indexOf("Pessoa responsável");
      i.department = deptIndex >= 0 ? row[deptIndex] : (board.department ?? "");
      i.responsiblePerson = personIndex >= 0 ? row[personIndex] : "";
      board.columns.forEach((c, n) => {
        const cell =
          row[rows[0].indexOf(c.name) >= 0 ? rows[0].indexOf(c.name) : 10 + n];
        i.values[c.id] = parseColumnCsv(c, cell ?? "");
      });
      validateColumnValues(board, i.values);
      await put("items", i);
      count++;
    }
    emit(`${count} itens importados.`);
  }
  const loadStatus =
    itemsLoading || itemsError ? (
      <section>
        <div className="board-title">
          <h1>{board.name}</h1>
        </div>
        {itemsError ? (
          <div role="alert">
            <p>{itemsError}</p>
            <button className="secondary" onClick={refresh}>
              Tentar novamente
            </button>
          </div>
        ) : (
          <p role="status">Carregando todos os itens do quadro…</p>
        )}
      </section>
    ) : null;
  return (
    <>
      {loadStatus}
      {batch && <BatchEditor board={board} items={all.filter(i => selected.includes(i.id))} initial={batch} close={() => { setBatch(null); setSelected([]); }} />}
      {calendarBatch && <CalendarBatch board={board} items={all.filter(i => selected.includes(i.id))} close={() => setCalendarBatch(false)} />}
      <EventOperations key={`event-${board.id}`} board={board}/>
      <ProductOperations key={`products-${board.id}`} board={board}/>
      <InstitutionalOperations key={`institutional-${board.id}`} board={board}/>
      <div hidden={itemsLoading || !!itemsError}>
        {board.readOnly && (
          <p className="info-banner" role="status">
            {navigator.onLine ? board.eventClosed ? "Evento encerrado: somente leitura. A mesa pode revisar a retrospectiva." : "Quadro da gestão anterior: somente leitura. Consulte os registros sem alterá-los." : "Offline: somente leitura. Reconecte-se para editar."}
          </p>
        )}
        {board.dateNote && (
          <div className="marine-board-note">
            {board.eventStart
              ? `${dateLabel(board.eventStart)} a ${dateLabel(board.eventEnd ?? "")} · ${board.dateNote}`
              : "Eventos sem data definida permanecem a confirmar."}
            {!canEditBoard(board, member!) && (
              <span>
                {" "}
                Estrutura em modo de leitura; edite somente demandas atribuídas
                à sua diretoria.
              </span>
            )}
          </div>
        )}
        <section className="board-heading">
          <div>
            <div className="eyebrow">
              <span
                className="tiny-square"
                style={{ background: board.color }}
              />{" "}
              {board.workspace.toUpperCase()} <ChevronRight size={12} />{" "}
              {board.module === "crm"
                ? "RELACIONAMENTOS"
                : board.module === "dev"
                  ? "PRODUTO"
                  : board.module === "service"
                    ? "SUPORTE"
                    : "PROJETOS E PROCESSOS"}
            </div>
            <div className="board-title">
              <h1>{board.name}</h1>
              <button
                className={"icon favorite " + (favorite ? "is-favorite" : "")}
                onClick={toggleFavorite}
                aria-label={favorite ? "Remover favorito" : "Favoritar quadro"}
              >
                <Star size={22} fill={favorite ? "currentColor" : "none"} />
              </button>
              <button
                className="icon"
                onClick={() => setSettings(true)}
                aria-label="Configurar quadro"
              >
                <MoreHorizontal size={22} />
              </button>
            </div>
            <p>{board.description}</p>
          </div>
          <div className="board-heading-actions">
            <div className="avatar-stack">
              {state.members
                .filter((m) => m.active)
                .slice(0, 3)
                .map((m) => (
                  <Avatar key={m.id} name={m.name} />
                ))}
            </div>
            <span className="team-count">
              {state.members.filter((m) => m.active).length} pessoas
            </span>
            <button
              className="secondary small"
              onClick={() => setSettings(true)}
            >
              <Users size={16} /> Compartilhar
            </button>
          </div>
        </section>
        <div className="board-summary">
          <span>
            <i className="summary-dot" />
            {active.length} itens
          </span>
          <span>
            <i className="summary-dot green" />
            {active.filter((i) => i.status === "Feito").length} concluídos
          </span>
          <span>
            <i className="summary-dot amber" />
            {active.filter((i) => overdue(i)).length} em atraso
          </span>
          <div className="summary-progress">
            <span>Progresso geral</span>
            <div>
              <i style={{ width: percent(active) + "%" }} />
            </div>
            <strong>{percent(active)}%</strong>
          </div>
        </div>
        <nav className="view-tabs">
          {tabs.map((t) => (
            <button
              key={t.id}
              className={view === t.id ? "active" : ""}
              onClick={() => setView(t.id)}
            >
              <t.icon size={17} />
              {t.name}
            </button>
          ))}
        </nav>
        <SavedViews key={board.id} board={board} config={{ view, search, filter, owner, sort: sort as "created" | "due" | "priority", groupBy, categoryFilters }} apply={config => { setView(config.view); setSearch(config.search); setFilter(config.filter); setOwner(config.owner); setSort(config.sort); setGroupBy(config.groupBy); setCategoryFilters(config.categoryFilters); }} />
        <CalendarQueue key={`queue-${board.id}`} board={board} open={setDetail} />
        <div className="board-toolbar">
          <div>
            <button className="primary small" onClick={() => setAdd(true)}>
              <Plus size={17} /> Novo{" "}
              {board.module === "service"
                ? "ticket"
                : board.module === "crm"
                  ? "negócio"
                  : "item"}
            </button>
            <div className="search-box">
              <Search size={16} />
              <input
                aria-label="Buscar itens"
                placeholder="Buscar neste quadro"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button
              className={"toolbar-button " + (showFilters ? "active" : "")}
              onClick={() => setShowFilters(!showFilters)}
            >
              <SlidersHorizontal size={17} /> Filtros
              {(filter || owner) && <span className="online-dot" />}
            </button>
            <button
              className="toolbar-button"
              onClick={() => setSort(sort === "due" ? "created" : "due")}
            >
              <ArrowDownUp size={17} /> Ordenar
            </button>
          </div>
          <div>
            <button
              className="toolbar-button"
              onClick={() => setAutomation(true)}
            >
              <Zap size={17} /> Automatizar
            </button>
            {member?.role === "admin" && board.accessPolicy !== "mesa" && <button className="toolbar-button" onClick={() => setGuestViews(true)}>Compartilhar leitura</button>}
            <button
              className="secondary small"
              onClick={() =>
                act(async () =>
                  download(
                    `${board.name}.json`,
                    JSON.stringify(await exportBackup(api, board.id), null, 2),
                    "application/json",
                  ),
                )
              }
            >
              Backup JSON do quadro
            </button>

            <button
              className="icon"
              onClick={() => act(exportCsv)}
              title="Exportar CSV"
              aria-label="Exportar CSV"
            >
              <Download size={18} />
            </button>
            <button
              className="icon"
              onClick={() => file.current?.click()}
              title="Importar CSV"
              aria-label="Importar CSV"
            >
              <Upload size={18} />
            </button>
            <input
              hidden
              ref={file}
              type="file"
              accept=".csv"
              onChange={(e) => {
                if (e.target.files?.[0])
                  act(() => importCsv(e.target.files![0]));
                e.target.value = "";
              }}
            />
            <button
              className={"icon " + (trash ? "active" : "")}
              onClick={() => setTrash(!trash)}
              title="Lixeira e arquivo"
              aria-label="Lixeira e arquivo"
            >
              <Archive size={18} />
            </button>
          </div>
        </div>
        {showFilters && (
          <div className="filter-bar">
            <select
              aria-label="Agrupar itens"
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value)}
            >
              <option value="group">Agrupar por grupo</option>
              <option value="status">Agrupar por status</option>
              <option value="owner">Agrupar por pessoa</option>
              {board.columns.filter(c => c.type === "select").map(c => <option key={c.id} value={c.id}>Agrupar por {c.name}</option>)}
            </select>
            <button
              onClick={() => {
                localStorage.setItem(
                  `gestao-view-${member!.id}-${board.id}`,
                  JSON.stringify({ view, filter, owner, sort, groupBy }),
                );
                emit("Visualização salva neste navegador.");
              }}
            >
              Salvar visualização
            </button>
            {board.columns.filter(c => ["select", "tags"].includes(c.type)).map(c => <label key={c.id}>Filtrar {c.name}<select aria-label={"Filtrar " + c.name} value={categoryFilters[c.id] ?? ""} onChange={e => setCategoryFilters({ ...categoryFilters, [c.id]: e.target.value })}><option value="">Todas as opções</option>{c.options?.map(o => <option key={o.id} value={o.name}>{o.name}</option>)}</select></label>)}
            <Filter size={16} />
            <select
              aria-label="Filtrar por status"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">Todos os status</option>
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <select
              aria-label="Filtrar por pessoa"
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
            >
              <option value="">Todas as pessoas</option>
              {state.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Ordenação"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="created">Ordem de criação</option>
              <option value="due">Prazo</option>
              <option value="priority">Prioridade</option>
            </select>
            <button
              onClick={() => {
                setFilter("");
                setOwner("");
                setSearch("");
              }}
            >
              Limpar filtros
            </button>
          </div>
        )}
        {selected.length > 0 && (
          <div className="bulk-bar">
            <strong>{selected.length} selecionados</strong>
            <select
              aria-label="Alterar status em lote"
              defaultValue=""
              onChange={(e) => { if (e.target.value) { setBatch({ status: e.target.value as Status }); e.target.value = ""; } }}
            >
              <option value="">Alterar status</option>
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button
              onClick={() => setBatch({ archived: true })}
            >
              <Archive size={15} /> Arquivar
            </button>
            <button onClick={() => setBatch({})}>Editar lote…</button>
            {!demo && <button onClick={() => setCalendarBatch(true)}>Enviar selecionados à Agenda…</button>}
            <button onClick={() => setSelected([])}>Cancelar seleção</button>
          </div>
        )}
        {trash ? (
          <>
            <h3 className="trash-title">Lixeira e itens arquivados</h3>
            {items.map((i) => (
              <div className="restore-row" key={i.id}>
                <span>{i.name}</span>
                <button
                  onClick={() =>
                    act(
                      () => update(i, { archived: false, deleted: false }),
                      "Item restaurado.",
                    )
                  }
                >
                  Restaurar
                </button>
              </div>
            ))}
            {!items.length && (
              <Empty title="Nenhum item arquivado ou excluído" />
            )}
          </>
        ) : view === "table" ? (
          <Suspense fallback={<p role="status">Carregando tabela...</p>}>
            <Table
              board={board}
              items={items}
              grouping={grouping}
              groupOf={groupOf}
              collapsed={collapsed}
              setCollapsed={setCollapsed}
              selected={selected}
              setSelected={setSelected}
              groupedAdd={groupedAdd}
              open={setDetail}
              addColumn={() => setColumn(true)}
              addGroup={() => setAddingGroup(true)}
              update={update}
            />
          </Suspense>
        ) : view === "cards" ? <ItemCards board={board} items={items} open={setDetail} update={update} /> : view === "kanban" ? (
          <Suspense fallback={<p role="status">Carregando Kanban...</p>}>
            <Kanban
              categoryColumn={categoryGroup}
              board={board}
              items={items}
              open={setDetail}
              addItem={addItem}
              update={update}
            />
          </Suspense>
        ) : view === "templates" ? (
          <TemplatesPanel board={board} />
        ) : view === "calendar" ? (
          <Calendar items={items} open={setDetail} event={board} />
        ) : view === "gantt" ? (
          <Suspense fallback={<p role="status">Carregando cronograma…</p>}>
            <Gantt items={items} open={setDetail} />
          </Suspense>
        ) : view === "dashboard" ? (
          <Suspense fallback={<p role="status">Carregando painel…</p>}>
            <Dashboard items={items} board={board} />
          </Suspense>
        ) : view === "workload" ? (
          <Suspense fallback={<p role="status">Carregando capacidade…</p>}>
            <Workload items={items} />
          </Suspense>
        ) : (
          <Suspense fallback={<p role="status">Carregando documentos…</p>}>
            <Documents board={board} />
          </Suspense>
        )}
        <div className="board-bottom">
          <span>
            <span className="online-dot" />{" "}
            {demo
              ? "Alterações salvas neste navegador"
              : "Atualizações em tempo real"}{" "}
            · {items.length} itens carregados
          </span>
          <button
            disabled={!member || !canEditBoard(board, member) || board.accessPolicy === "mesa"}
            onClick={() => {
              if (demo) {
                emit(
                  "Formulários públicos exigem a conexão com Firebase.",
                  true,
                );
                return;
              }
              setFormUrl("open");
            }}
          >
            <Link size={14} /> Formulário de entrada
          </button>
        </div>
      </div>
      {detail && (
        <ItemDialog
          itemId={detail}
          board={board}
          close={() => setDetail(null)}
          navigate={setDetail}
        />
      )}{" "}
      {add && (
        <NewItem
          close={() => setAdd(false)}
          board={board}
          save={async (name, group) => {
            const i = await addItem(name, group);
            setAdd(false);
            setDetail(i.id);
          }}
        />
      )}
      {column && <NewColumn close={() => setColumn(false)} board={board} />}{" "}
      {automation && (
        <Automations board={board} close={() => setAutomation(false)} />
      )}{" "}
      {settings && (
        <BoardSettings board={board} close={() => setSettings(false)} />
      )}{" "}
      {addingGroup && (
        <Modal title="Adicionar grupo" close={() => setAddingGroup(false)}>
          <form
            className="modal-body"
            onSubmit={(e) => {
              e.preventDefault();
              act(async () => {
                if (board.groups.includes(groupName.trim()))
                  throw Error("Este grupo já existe.");
                await put("boards", {
                  ...board,
                  groups: [...board.groups, groupName.trim()],
                  updatedAt: new Date().toISOString(),
                });
                setAddingGroup(false);
                setGroupName("");
              });
            }}
          >
            <label>
              Nome do grupo
              <input
                required
                maxLength={120}
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
              />
            </label>
            <button className="primary">Adicionar</button>
          </form>
        </Modal>
      )}
      {guestViews && <GuestViews board={board} close={() => setGuestViews(false)} />}
      {formUrl && <PublicFormSettings board={board} close={() => setFormUrl("")} />}
    </>
  );
}

function NewItem({
  board,
  close,
  save,
}: {
  board: Board;
  close: () => void;
  save: (name: string, group: string) => Promise<void>;
}) {
  const [name, setName] = useState(""),
    [group, setGroup] = useState(board.groups[0]),
    [busy, setBusy] = useState(false);
  return (
    <Modal title="Adicionar item" close={close}>
      <form
        className="modal-body"
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          act(() => save(name.trim(), group)).finally(() => setBusy(false));
        }}
      >
        <label>
          Nome
          <input
            autoFocus
            required
            maxLength={240}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Grupo
          <select value={group} onChange={(e) => setGroup(e.target.value)}>
            {board.groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
        <button className="primary" disabled={busy || !name.trim()}>
          {busy ? "Salvando…" : "Adicionar item"}
        </button>
      </form>
    </Modal>
  );
}
function NewColumn({ board, close }: { board: Board; close: () => void }) {
  const { put, state } = useData();
  const [name, setName] = useState(""),
    [type, setType] = useState<Column["type"]>("text"),
    [expression, setExpression] = useState(""),
    [targetBoardId, setTargetBoardId] = useState(""),
    [relationColumnId, setRelationColumnId] = useState(""),
    [newOptions, setNewOptions] = useState(""),
    [mirrorColumnId, setMirrorColumnId] = useState("name");
  return (
    <Modal title="Personalizar coluna" close={close}>
      <form
        className="modal-body"
        onSubmit={(e) => {
          e.preventDefault();
          act(async () => {
            const c: Column = {
              id: crypto.randomUUID(),
              name: name.trim(),
              type,
              ...(["select", "tags"].includes(type) ? { options: newOptions.split("\n").map(v => v.trim()).filter(Boolean).map((name, n) => ({ id: crypto.randomUUID(), name, color: ["#176b83", "#8c4c94", "#ad6522", "#287747"][n % 4] })) } : {}),
              ...(type === "formula" ? { formula: expression } : {}),
              ...(type === "relation" ? { targetBoardId } : {}),
              ...(type === "mirror"
                ? { relationColumnId, mirrorColumnId }
                : {}),
            };
            if (board.columns.length >= 40) throw Error("Limite de 40 colunas por quadro.");
            await put("boards", {
              ...board,
              columns: [...board.columns, c],
              updatedAt: new Date().toISOString(),
            });
            close();
          });
        }}
      >
        <label>
          Nome
          <input
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Tipo
          <select
            value={type}
            onChange={(e) => setType(e.target.value as Column["type"])}
          >
            <option value="text">Texto</option>
            <option value="number">Número</option>
            <option value="select">Seleção</option><option value="tags">Etiquetas</option><option value="currency">Moeda (R$)</option><option value="location">Localização</option>
            <option value="date">Data</option>
            <option value="checkbox">Checkbox</option>
            <option value="link">Link</option>
            <option value="formula">Fórmula aritmética</option>
            <option value="relation">Relação com outro quadro</option>
            <option value="mirror">Espelhamento de um item relacionado</option>
          </select>
        </label>
        {["select", "tags"].includes(type) && <label>Opções (uma por linha)<textarea value={newOptions} onChange={e => setNewOptions(e.target.value)} /></label>}
        {type === "relation" && (
          <label>
            Quadro relacionado
            <select
              required
              value={targetBoardId}
              onChange={(e) => setTargetBoardId(e.target.value)}
            >
              <option value="">Selecione um quadro</option>
              {state.boards
                .filter((b) => b.id !== board.id && !b.archived)
                .map((b) => (
                  <option value={b.id} key={b.id}>
                    {b.name}
                  </option>
                ))}
            </select>
            <small>
              Uma relação por célula. A seleção carrega até 100 itens recentes
              do quadro relacionado.
            </small>
          </label>
        )}
        {type === "mirror" && (
          <>
            <label>
              Coluna de relação
              <select
                required
                value={relationColumnId}
                onChange={(e) => setRelationColumnId(e.target.value)}
              >
                <option value="">Selecione</option>
                {board.columns
                  .filter((c) => c.type === "relation")
                  .map((c) => (
                    <option value={c.id} key={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Campo espelhado
              <select
                value={mirrorColumnId}
                onChange={(e) => setMirrorColumnId(e.target.value)}
              >
                <option value="name">Nome</option>
                <option value="status">Status</option>
                <option value="estimate">Estimativa</option>
                {state.boards
                  .find(
                    (b) =>
                      b.id ===
                      board.columns.find((c) => c.id === relationColumnId)
                        ?.targetBoardId,
                  )
                  ?.columns.filter(
                    (c) => !["mirror", "relation"].includes(c.type),
                  )
                  .map((c) => (
                    <option value={c.id} key={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
          </>
        )}
        {type === "formula" && (
          <>
            <label>
              Expressão
              <input
                required
                value={expression}
                onChange={(e) => setExpression(e.target.value)}
                placeholder="{estimate} * 100"
              />
            </label>
            <small>
              Use +, −, *, / e parênteses. Campos: {"{estimate}"}, {"{minutes}"}
              {board.columns
                .filter((c) => c.type === "number")
                .map((c) => ` · ${c.name}: {${c.id}}`)
                .join("")}
            </small>
          </>
        )}
        <button className="primary" disabled={!name.trim()}>
          Adicionar coluna
        </button>
      </form>
    </Modal>
  );
}

function Automations({ board, close }: { board: Board; close: () => void }) {
  const { state, put, demo, api } = useData();
  const [runs, setRuns] = useState<any[]>([]);
  async function loadRuns() {
    if (!demo) setRuns(await api<any[]>(`/boards/${board.id}/automation-runs`));
  }
  useEffect(() => {
    act(loadRuns);
  }, [board.id, demo]);
  const [name, setName] = useState(""),
    [trigger, setTrigger] = useState<"status" | "overdue" | "created">(
      "status",
    ),
    [condition, setCondition] = useState("Feito"),
    [action, setAction] = useState<"notify" | "status">("notify"),
    [value, setValue] = useState("Uma tarefa foi concluída.");
  return (
    <Modal title="Automações do quadro" close={close} wide>
      <div className="modal-body">
        <p>Limite de 10 regras por quadro, com até 3 ações por receita. Sem repetição ao reabrir a aba.</p>
        <AutomationRecipe board={board} />
        {state.automations
          .filter((a) => a.boardId === board.id)
          .map((a) => (
            <div className="automation-row" key={a.id}>
              <Zap size={18} />
              <div>
                <strong>{a.name}</strong>
                <small>
                  {automationTriggerLabels[a.trigger]} · {a.actions?.map(s => automationActionLabels[s.type]).join(" → ") || `${automationActionLabels[a.action]}: ${a.value}`}
                </small>
              </div>
              <label className="switch">
                <input
                  aria-label={"Ativar " + a.name}
                  type="checkbox"
                  checked={a.enabled}
                  onChange={(e) =>
                    act(() =>
                      put("automations", { ...a, enabled: e.target.checked }),
                    )
                  }
                />{" "}
                Ativa
              </label>
            </div>
          ))}
        <form
          className="automation-form"
          onSubmit={(e) => {
            e.preventDefault();
            act(async () => {
              await put("automations", {
                id: crypto.randomUUID(),
                boardId: board.id,
                name: name.trim(),
                trigger,
                condition,
                action,
                value,
                enabled: true,
              });
              setName("");
            }, "Automação criada.");
          }}
        >
          <label>
            Nome
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <div className="form-grid">
            <label>
              Quando
              <select
                value={trigger}
                onChange={(e) => setTrigger(e.target.value as typeof trigger)}
              >
                <option value="status">O status mudar para</option>
                <option value="created">Um item for criado</option>
                <option value="overdue">O prazo estiver vencido</option>
              </select>
            </label>
            {trigger === "status" && (
              <label>
                Status
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value)}
                >
                  {statuses.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Então
              <select
                value={action}
                onChange={(e) => {
                  setAction(e.target.value as typeof action);
                  setValue(
                    e.target.value === "status"
                      ? "Em andamento"
                      : "Uma tarefa precisa de atenção.",
                  );
                }}
              >
                <option value="notify">Notificar o responsável</option>
                <option value="status">Alterar status</option>
              </select>
            </label>
            <label>
              Valor
              {action === "status" ? (
                <select
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                >
                  {statuses.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              ) : (
                <input
                  required
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
              )}
            </label>
          </div>
          <button className="primary" disabled={!name.trim()}>
            Criar automação
          </button>
        </form>
        <div className="section-heading">
          <h3>Histórico de execução</h3>
          <button
            type="button"
            className="secondary small"
            disabled={demo}
            onClick={() => act(loadRuns)}
          >
            Atualizar histórico
          </button>
        </div>
        {runs
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 50)
          .map((run) => (
            <div className="automation-row" key={run.id}>
              <div>
                <strong>
                  {run.state === "done"
                    ? "Executada"
                    : run.state === "failed"
                      ? "Falha"
                      : "Ignorada"}
                </strong>
                <small>
                  {new Date(run.createdAt).toLocaleString("pt-BR", {
                    timeZone: "America/Sao_Paulo",
                  })}{" "}
                  · {run.reason ?? run.error ?? "Ação concluída"}
                </small>
              </div>
            </div>
          ))}
        {!runs.length && (
          <p className="hint">As execuções processadas aparecerão aqui.</p>
        )}
        {demo && (
          <p className="hint">
            Na demonstração as regras são salvas; a execução depende do backend
            conectado.
          </p>
        )}
      </div>
    </Modal>
  );
}
function BoardSettings({ board, close }: { board: Board; close: () => void }) {
  const { put, state, member } = useData();
  const [draft, setDraft] = useState(board);
  return (
    <Modal title="Configurações e acesso" close={close}>
      <form
        className="modal-body"
        onSubmit={(e) => {
          e.preventDefault();
          act(async () => {
            await put("boards", {
              ...draft,
              updatedAt: new Date().toISOString(),
            });
            close();
          }, "Quadro atualizado.");
        }}
      >
        <label>
          Nome
          <input
            required
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </label>
        <label>
          Descrição
          <textarea
            value={draft.description}
            onChange={(e) =>
              setDraft({ ...draft, description: e.target.value })
            }
          />
        </label>
        <label>
          Cor
          <input
            type="color"
            value={draft.color}
            onChange={(e) => setDraft({ ...draft, color: e.target.value })}
          />
        </label>
        <div className="form-grid">
          <label>
            Espaço de trabalho
            <input
              required
              maxLength={120}
              value={draft.workspace}
              onChange={(e) =>
                setDraft({ ...draft, workspace: e.target.value })
              }
            />
          </label>
          <label>
            Pasta
            <input
              maxLength={120}
              value={draft.folder ?? ""}
              onChange={(e) => setDraft({ ...draft, folder: e.target.value })}
              placeholder="Ex.: Marketing"
            />
          </label>
        </div>
        {board.module === "crm" && (
          <label>
            Meta de receita (R$)
            <input
              type="number"
              min="0"
              value={draft.goal ?? 0}
              onChange={(e) =>
                setDraft({ ...draft, goal: Number(e.target.value) })
              }
            />
          </label>
        )}
        {board.module === "service" && (
          <>
            <h3>Atendimento</h3>
            <div className="form-grid">
              <label>
                Início do expediente (hora)
                <input
                  type="number"
                  min="0"
                  max="23"
                  value={draft.businessHours?.start ?? 9}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      businessHours: {
                        start: Number(e.target.value),
                        end: draft.businessHours?.end ?? 18,
                        days: draft.businessHours?.days ?? [1, 2, 3, 4, 5],
                      },
                    })
                  }
                />
              </label>
              <label>
                Fim do expediente (hora)
                <input
                  type="number"
                  min="1"
                  max="24"
                  value={draft.businessHours?.end ?? 18}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      businessHours: {
                        start: draft.businessHours?.start ?? 9,
                        end: Number(e.target.value),
                        days: draft.businessHours?.days ?? [1, 2, 3, 4, 5],
                      },
                    })
                  }
                />
              </label>
            </div>
            <fieldset>
              <legend>Dias de atendimento</legend>
              {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map(
                (day, n) => (
                  <label className="check-label" key={day}>
                    <input
                      type="checkbox"
                      checked={(
                        draft.businessHours?.days ?? [1, 2, 3, 4, 5]
                      ).includes(n)}
                      onChange={(e) => {
                        const days = draft.businessHours?.days ?? [
                          1, 2, 3, 4, 5,
                        ];
                        setDraft({
                          ...draft,
                          businessHours: {
                            start: draft.businessHours?.start ?? 9,
                            end: draft.businessHours?.end ?? 18,
                            days: e.target.checked
                              ? [...days, n]
                              : days.filter((d) => d !== n),
                          },
                        });
                      }}
                    />
                    {day}
                  </label>
                ),
              )}
            </fieldset>
            <label>
              Respostas padronizadas
              <textarea
                rows={4}
                value={(draft.cannedResponses ?? []).join("\n")}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    cannedResponses: e.target.value.split("\n").filter(Boolean),
                  })
                }
                placeholder="Uma resposta por linha"
              />
            </label>
          </>
        )}
        <label>
          Visibilidade
          <select
            value={draft.visibility}
            onChange={(e) =>
              setDraft({
                ...draft,
                visibility: e.target.value as Board["visibility"],
              })
            }
          >
            <option value="team">Toda a equipe</option>
            <option value="private">Privado</option>
          </select>
        </label>
        {draft.visibility === "private" && (
          <fieldset>
            <legend>Membros com acesso</legend>
            {state.members.map((m) => (
              <label className="check-label" key={m.id}>
                <input
                  type="checkbox"
                  checked={draft.memberIds.includes(m.id)}
                  disabled={m.id === member!.id}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      memberIds: e.target.checked
                        ? [...draft.memberIds, m.id]
                        : draft.memberIds.filter((id) => id !== m.id),
                    })
                  }
                />
                {m.name}
              </label>
            ))}
          </fieldset>
        )}
        {draft.visibility === "private" && (
          <fieldset>
            <legend>Equipes com acesso</legend>
            {state.teams.map((team) => (
              <label className="check-label" key={team.id}>
                <input
                  type="checkbox"
                  disabled={member!.role !== "admin"}
                  checked={(draft.teamIds ?? []).includes(team.id)}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      teamIds: e.target.checked
                        ? [...(draft.teamIds ?? []), team.id]
                        : (draft.teamIds ?? []).filter((id) => id !== team.id),
                    })
                  }
                />
                {team.name}
              </label>
            ))}
            {!state.teams.length && (
              <small>Crie equipes nas configurações da plataforma.</small>
            )}
          </fieldset>
        )}
        <button className="primary">Salvar configurações</button>
        <button
          type="button"
          className="danger secondary"
          onClick={() =>
            act(async () => {
              await put("boards", {
                ...board,
                archived: true,
                updatedAt: new Date().toISOString(),
              });
              close();
            }, "Quadro arquivado. Restaure em Configurações.")
          }
        >
          Arquivar quadro
        </button>
      </form>
    </Modal>
  );
}
