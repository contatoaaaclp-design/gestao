import { TemplatesPanel } from "./Marine";
import { exportBackup } from "./backup";
import { departments } from "../shared/marine";
import { useEffect, useRef, useState } from "react";
import {
  Star,
  MoreHorizontal,
  Plus,
  Search,
  SlidersHorizontal,
  Users,
  ArrowDownUp,
  Download,
  Upload,
  Table2,
  Columns3,
  CalendarDays,
  ChartNoAxesCombined,
  GanttChart,
  FileText,
  Zap,
  ChevronDown,
  ChevronRight,
  MessageSquare,
  Check,
  Link,
  Clock,
  Trash2,
  Archive,
  Copy,
  Filter,
  LayoutDashboard,
  Flag,
  Send,
} from "lucide-react";
import {
  type Board,
  type Item,
  type Status,
  type Priority,
  type Column,
  statuses,
  priorities,
  newItem,
  visibleItems,
  percent,
  overdue,
  csv,
  parseCsv,
  formula,
  criticalPath,
  canEditItem,
  canEditBoard,
} from "../shared/model";
import { useData } from "./data";
import {
  Avatar,
  Empty,
  Modal,
  act,
  emit,
  dateLabel,
  money,
  download,
} from "./ui";
import { ItemDetail } from "./ItemDetail";
import { Documents } from "./Documents";
import { RelationCell } from "./RelationCell";
import { slaBreached } from "../shared/service";
import { Burndown } from "./Burndown";
type View =
  | "table"
  | "kanban"
  | "calendar"
  | "gantt"
  | "dashboard"
  | "workload"
  | "docs"
  | "templates";
const tabs: { id: View; name: string; icon: typeof Table2 }[] = [
  { id: "table", name: "Quadro principal", icon: Table2 },
  { id: "kanban", name: "Kanban", icon: Columns3 },
  { id: "calendar", name: "Calendário", icon: CalendarDays },
  { id: "gantt", name: "Gantt", icon: GanttChart },
  { id: "dashboard", name: "Painel", icon: ChartNoAxesCombined },
  { id: "workload", name: "Carga de trabalho", icon: Users },
  { id: "templates", name: "Modelos", icon: Copy },
  { id: "docs", name: "Documentos", icon: FileText },
];
export const statusClass = (s: string) => "status-" + s.replaceAll(" ", "-");
export function BoardView({
  board,
  favorite,
  toggleFavorite,
}: {
  board: Board;
  favorite: boolean;
  toggleFavorite: () => void;
}) {
  const { state, put, member, more, pageSize, demo, api } = useData();
  const [view, setView] = useState<View>("table"),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState(""),
    [owner, setOwner] = useState(""),
    [sort, setSort] = useState("created"),
    [showFilters, setShowFilters] = useState(false),
    [selected, setSelected] = useState<string[]>([]),
    [detail, setDetail] = useState<string | null>(null),
    [add, setAdd] = useState(false),
    [column, setColumn] = useState(false),
    [automation, setAutomation] = useState(false),
    [settings, setSettings] = useState(false),
    [collapsed, setCollapsed] = useState<string[]>([]),
    [groupName, setGroupName] = useState(""),
    [addingGroup, setAddingGroup] = useState(false),
    [trash, setTrash] = useState(false),
    [formUrl, setFormUrl] = useState(""),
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
    } catch {}
  }, [board.id]);
  const file = useRef<HTMLInputElement>(null);
  const all = state.items.filter((i) => i.boardId === board.id);
  let items = (
    trash ? all.filter((i) => i.deleted || i.archived) : visibleItems(all)
  ).filter(
    (i) =>
      i.name.toLowerCase().includes(search.toLowerCase()) &&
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
  const grouping =
    groupBy === "status"
      ? [...statuses]
      : groupBy === "owner"
        ? ["Não atribuído", ...state.members.map((m) => m.name)]
        : [...new Set([...board.groups, ...items.map((i) => i.group)])];
  const groupOf = (i: Item) =>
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
    if (groupBy === "status") await update(i, { status: group as Status });
    if (groupBy === "owner")
      await update(i, {
        owner: state.members.find((m) => m.name === group)?.id ?? "",
      });
    return i;
  }
  const currentItem = all.find((i) => i.id === detail);
  async function update(item: Item, patch: Partial<Item>) {
    if (!canEditItem(board,item,member!)) throw Error("Esta demanda está em modo de leitura para sua diretoria.");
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
    let exportItems=items;
    if(!demo){exportItems=[];let pageToken="";do{const page=await api<{items:Item[];nextPageToken?:string}>(`/export?boardId=${board.id}&kind=items`+(pageToken?"&pageToken="+encodeURIComponent(pageToken):""));exportItems.push(...page.items);pageToken=page.nextPageToken ?? "";}while(pageToken);}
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
      const deptIndex=rows[0].indexOf("Diretoria"), personIndex=rows[0].indexOf("Pessoa responsável");
      i.department=deptIndex>=0 ? row[deptIndex] : board.department ?? "";
      i.responsiblePerson=personIndex>=0 ? row[personIndex] : "";
      board.columns.forEach((c, n) => {
        const cell=row[rows[0].indexOf(c.name)>=0 ? rows[0].indexOf(c.name) : 10+n];
        i.values[c.id] =
          c.type === "number"
            ? Number(cell) || 0
            : c.type === "checkbox"
              ? cell === "true"
              : (cell ?? "");
      });
      await put("items", i);
      count++;
    }
    emit(`${count} itens importados.`);
  }
  return (
    <>
      {board.readOnly && <p className="info-banner" role="status">Quadro da gestão anterior: somente leitura. Consulte os registros sem alterá-los.</p>}
      {board.dateNote && <div className="marine-board-note">{board.eventStart ? `${dateLabel(board.eventStart)} a ${dateLabel(board.eventEnd ?? "")} · ${board.dateNote}` : "Eventos sem data definida permanecem a confirmar."}{!canEditBoard(board,member!) && <span> Estrutura em modo de leitura; edite somente demandas atribuídas à sua diretoria.</span>}</div>}
      <section className="board-heading">
        <div>
          <div className="eyebrow">
            <span className="tiny-square" style={{ background: board.color }} />{" "}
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
          <button className="secondary small" onClick={() => setSettings(true)}>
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
        <button className="secondary small" onClick={()=>act(async()=>download(`${board.name}.json`,JSON.stringify(await exportBackup(api,board.id),null,2),"application/json"))}>Backup JSON do quadro</button>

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
              if (e.target.files?.[0]) act(() => importCsv(e.target.files![0]));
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
            onChange={(e) => {
              if (e.target.value)
                act(async () => {
                  for (const i of items.filter((i) => selected.includes(i.id)))
                    await update(i, { status: e.target.value as Status });
                  setSelected([]);
                });
            }}
          >
            <option value="">Alterar status</option>
            {statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <button
            onClick={() =>
              act(async () => {
                for (const i of items.filter((i) => selected.includes(i.id)))
                  await update(i, { archived: true });
                setSelected([]);
              })
            }
          >
            <Archive size={15} /> Arquivar
          </button>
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
          {!items.length && <Empty title="Nenhum item arquivado ou excluído" />}
        </>
      ) : view === "table" ? (
        <div className="groups">
          {grouping.map((group, n) => {
            const groupItems = items.filter(
              (i) => groupOf(i) === group && !i.parentId,
            );
            const color = ["#7464ed", "#239e91", "#db9c3e", "#4485cf"][n % 4];
            return (
              <section
                className="item-group"
                key={group}
                style={{ "--group-color": color } as React.CSSProperties}
              >
                <header className="group-heading">
                  <button
                    className="icon"
                    aria-label={"Recolher " + group}
                    onClick={() =>
                      setCollapsed(
                        collapsed.includes(group)
                          ? collapsed.filter((g) => g !== group)
                          : [...collapsed, group],
                      )
                    }
                  >
                    {collapsed.includes(group) ? (
                      <ChevronRight size={19} />
                    ) : (
                      <ChevronDown size={19} />
                    )}
                  </button>
                  <h2>{group}</h2>
                  <span>{groupItems.length} itens</span>
                  <div className="group-line" />
                  <button
                    className="icon"
                    onClick={() =>
                      act(() =>
                        groupedAdd("Novo item", group).then((i) =>
                          setDetail(i.id),
                        ),
                      )
                    }
                    aria-label={"Adicionar item em " + group}
                  >
                    <Plus size={18} />
                  </button>
                </header>
                {!collapsed.includes(group) && (
                  <>
                    <div className="table-scroll">
                      <table className="item-table">
                        <thead>
                          <tr>
                            <th className="check-cell">
                              <input
                                aria-label={"Selecionar grupo " + group}
                                type="checkbox"
                                checked={
                                  groupItems.length > 0 &&
                                  groupItems.every((i) =>
                                    selected.includes(i.id),
                                  )
                                }
                                onChange={(e) =>
                                  setSelected(
                                    e.target.checked
                                      ? [
                                          ...new Set([
                                            ...selected,
                                            ...groupItems.map((i) => i.id),
                                          ]),
                                        ]
                                      : selected.filter(
                                          (id) =>
                                            !groupItems.some(
                                              (i) => i.id === id,
                                            ),
                                        ),
                                  )
                                }
                              />
                            </th>
                            <th className="item-name-col">
                              {board.module === "service"
                                ? "Solicitação"
                                : board.module === "crm"
                                  ? "Oportunidade"
                                  : "Item"}
                            </th>
                            <th>Responsável</th>
                            <th>Status</th>
                            <th>Prazo</th>
                            <th>Prioridade</th>
                            {board.accessPolicy && <th>Diretoria</th>}
                            {board.columns.map((c) => (
                              <th key={c.id}>{c.name}</th>
                            ))}
                            <th className="add-col">
                              <button
                                className="icon"
                                aria-label="Adicionar coluna"
                                onClick={() => setColumn(true)}
                              >
                                <Plus size={16} />
                              </button>
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {groupItems
                            .flatMap((i) => [
                              i,
                              ...items.filter(
                                (child) => child.parentId === i.id,
                              ),
                            ])
                            .map((i) => (
                              <tr
                                key={i.id}
                                className={
                                  selected.includes(i.id) ? "row-selected" : ""
                                }
                              >
                                <td className="check-cell">
                                  <input disabled={!canEditItem(board,i,member!)}
                                    type="checkbox"
                                    checked={selected.includes(i.id)}
                                    onChange={(e) =>
                                      setSelected(
                                        e.target.checked
                                          ? [...selected, i.id]
                                          : selected.filter(
                                              (id) => id !== i.id,
                                            ),
                                      )
                                    }
                                    aria-label={"Selecionar " + i.name}
                                  />
                                </td>
                                <td className="item-name-cell">
                                  <button onClick={() => setDetail(i.id)}>
                                    <span
                                      className={
                                        "item-check " +
                                        (i.status === "Feito" ? "done" : "")
                                      }
                                    >
                                      {i.parentId ? (
                                        "↳"
                                      ) : i.status === "Feito" ? (
                                        <Check size={12} />
                                      ) : null}
                                    </span>
                                    <span>{i.name}</span>
                                    <MessageSquare
                                      size={14}
                                      className="comment-icon"
                                    />
                                  </button>
                                </td>
                                <td>
                                  <select disabled={!canEditItem(board,i,member!)}
                                    className="cell-select owner-select"
                                    value={i.owner}
                                    onChange={(e) =>
                                      act(() =>
                                        update(i, { owner: e.target.value }),
                                      )
                                    }
                                    aria-label={"Responsável por " + i.name}
                                  >
                                    <option value="">Não atribuído</option>
                                    {state.members
                                      .filter((m) => m.active)
                                      .map((m) => (
                                        <option key={m.id} value={m.id}>
                                          {m.name}
                                        </option>
                                      ))}
                                  </select>
                                  {i.responsiblePerson && <small>{i.responsiblePerson}</small>}
                                </td>
                                <td
                                  className={
                                    "status-cell " + statusClass(i.status)
                                  }
                                >
                                  <select disabled={!canEditItem(board,i,member!)}
                                    aria-label={"Status de " + i.name}
                                    value={i.status}
                                    onChange={(e) =>
                                      act(() =>
                                        update(i, {
                                          status: e.target.value as Status,
                                        }),
                                      )
                                    }
                                  >
                                    {statuses.map((s) => (
                                      <option key={s}>{s}</option>
                                    ))}
                                  </select>
                                </td>
                                <td>
                                  <label
                                    className={
                                      "date-control " +
                                      (overdue(i) ? "late" : "")
                                    }
                                  >
                                    <span>{dateLabel(i.due)}</span>
                                    <CalendarDays size={12} />
                                    <input disabled={!canEditItem(board,i,member!)}
                                      className={
                                        "cell-date " +
                                        (overdue(i) ? "late" : "")
                                      }
                                      aria-label={"Prazo de " + i.name}
                                      type="date"
                                      value={i.due}
                                      onChange={(e) =>
                                        act(() =>
                                          update(i, { due: e.target.value }),
                                        )
                                      }
                                    />
                                  </label>
                                </td>
                                <td>
                                  <select disabled={!canEditItem(board,i,member!)}
                                    className={
                                      "cell-select priority priority-" +
                                      i.priority
                                    }
                                    value={i.priority}
                                    aria-label={"Prioridade de " + i.name}
                                    onChange={(e) =>
                                      act(() =>
                                        update(i, {
                                          priority: e.target.value as Priority,
                                        }),
                                      )
                                    }
                                  >
                                    {priorities.map((p) => (
                                      <option key={p}>{p}</option>
                                    ))}
                                  </select>
                                </td>
                                {board.accessPolicy && <td><select aria-label={"Diretoria de " + i.name} value={i.department ?? ""} disabled={!canEditItem(board,i,member!)} onChange={e=>act(()=>update(i,{department:e.target.value}))}><option value="">a confirmar</option>{departments.map(d=><option key={d}>{d}</option>)}</select></td>}
                                {board.columns.map((c) => (
                                  <td key={c.id}>
                                    {c.type === "relation" ||
                                    c.type === "mirror" ? (
                                      <RelationCell
                                        board={board}
                                        item={i}
                                        column={c}
                                        change={(value) =>
                                          act(() =>
                                            update(i, {
                                              values: {
                                                ...i.values,
                                                [c.id]: value,
                                              },
                                            }),
                                          )
                                        }
                                      />
                                    ) : c.type === "formula" ? (
                                      <span>
                                        {formula(c.formula ?? "", {
                                          ...i.values,
                                          estimate: i.estimate,
                                          minutes: i.minutes,
                                        }) ?? "—"}
                                      </span>
                                    ) : c.type === "checkbox" ? (
                                      <input disabled={!canEditItem(board,i,member!)}
                                        aria-label={c.name + " de " + i.name}
                                        type="checkbox"
                                        checked={!!i.values[c.id]}
                                        onChange={(e) =>
                                          act(() =>
                                            update(i, {
                                              values: {
                                                ...i.values,
                                                [c.id]: e.target.checked,
                                              },
                                            }),
                                          )
                                        }
                                      />
                                    ) : (
                                      <input disabled={!canEditItem(board,i,member!)}
                                        className="cell-input"
                                        aria-label={c.name + " de " + i.name}
                                        type={
                                          c.type === "number"
                                            ? "number"
                                            : c.type === "date"
                                              ? "date"
                                              : c.type === "link"
                                                ? "url"
                                                : "text"
                                        }
                                        defaultValue={String(
                                          i.values[c.id] ?? "",
                                        )}
                                        key={
                                          i.id + c.id + String(i.values[c.id])
                                        }
                                        onBlur={(e) => {
                                          const v =
                                            c.type === "number"
                                              ? Number(e.target.value)
                                              : e.target.value;
                                          if (v !== (i.values[c.id] ?? ""))
                                            act(() =>
                                              update(i, {
                                                values: {
                                                  ...i.values,
                                                  [c.id]: v,
                                                },
                                              }),
                                            );
                                        }}
                                      />
                                    )}
                                  </td>
                                ))}
                                <td>
                                  <button
                                    className="icon row-more"
                                    onClick={() => setDetail(i.id)}
                                    aria-label={"Abrir " + i.name}
                                  >
                                    <MoreHorizontal size={16} />
                                  </button>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                    <QuickAdd add={(name) => groupedAdd(name, group)} />
                    {groupItems.length > 0 && (
                      <div className="group-footer">
                        <span>{groupItems.length} itens neste grupo</span>
                        <div className="status-distribution">
                          {statuses.map((s) => (
                            <i
                              key={s}
                              className={statusClass(s)}
                              title={s}
                              style={{
                                width:
                                  (groupItems.filter((i) => i.status === s)
                                    .length /
                                    groupItems.length) *
                                    100 +
                                  "%",
                              }}
                            />
                          ))}
                        </div>
                        <span>{percent(groupItems)}% concluído</span>
                      </div>
                    )}
                  </>
                )}
              </section>
            );
          })}
          <button className="new-group" onClick={() => setAddingGroup(true)}>
            <Plus size={17} /> Adicionar grupo
          </button>
        </div>
      ) : view === "kanban" ? (
        <div className="kanban">
          {(board.module === "crm" ? board.groups : [...statuses]).map((s) => (
            <section
              key={s}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const i = items.find(
                  (i) => i.id === e.dataTransfer.getData("text/plain"),
                );
                if (i)
                  act(() =>
                    update(
                      i,
                      board.module === "crm"
                        ? { group: s }
                        : { status: s as Status },
                    ),
                  );
              }}
            >
              <header>
                <span className={"status-dot " + statusClass(s)} />
                <strong>{s}</strong>
                <span>
                  {
                    items.filter(
                      (i) =>
                        (board.module === "crm" ? i.group : i.status) === s,
                    ).length
                  }
                </span>
              </header>
              {items
                .filter(
                  (i) => (board.module === "crm" ? i.group : i.status) === s,
                )
                .map((i) => (
                  <button
                    className="kanban-card"
                    key={i.id}
                    draggable
                    onDragStart={(e) =>
                      e.dataTransfer.setData("text/plain", i.id)
                    }
                    onClick={() => setDetail(i.id)}
                  >
                    <span className={"priority-label priority-" + i.priority}>
                      {i.priority}
                    </span>
                    <h3>{i.name}</h3>
                    <p>{i.group}</p>
                    <div>
                      <span className={overdue(i) ? "late" : ""}>
                        <CalendarDays size={13} />
                        {dateLabel(i.due)}
                      </span>
                      {i.owner && (
                        <Avatar
                          name={
                            state.members.find((m) => m.id === i.owner)?.name ??
                            "?"
                          }
                          size={24}
                        />
                      )}
                    </div>
                  </button>
                ))}
              <button
                className="kanban-add"
                onClick={() =>
                  act(async () => {
                    const i = await addItem("Novo item");
                    await update(
                      i,
                      board.module === "crm"
                        ? { group: s }
                        : { status: s as Status },
                    );
                    setDetail(i.id);
                  })
                }
              >
                <Plus size={16} /> Adicionar item
              </button>
            </section>
          ))}
        </div>
      ) : view === "templates" ? (
        <TemplatesPanel board={board}/>
      ) : view === "calendar" ? (
        <Calendar items={items} open={setDetail} event={board} />
      ) : view === "gantt" ? (
        <Gantt items={items} open={setDetail} />
      ) : view === "dashboard" ? (
        <Dashboard items={items} board={board} />
      ) : view === "workload" ? (
        <Workload items={items} />
      ) : (
        <Documents board={board} />
      )}
      <div className="board-bottom">
        <span>
          <span className="online-dot" />{" "}
          {demo
            ? "Alterações salvas neste navegador"
            : "Atualizações em tempo real"}{" "}
          · {items.length} itens carregados
        </span>
        {!demo && all.length >= pageSize && (
          <button onClick={more}>Carregar mais 100 itens</button>
        )}
        <button
          onClick={() => {
            if (demo) {
              emit("Formulários públicos exigem a conexão com Firebase.", true);
              return;
            }
            act(async () => {
              const r = await api<{ url: string }>(`/boards/${board.id}/form`, {
                method: "POST",
              });
              setFormUrl(r.url);
            });
          }}
        >
          <Link size={14} /> Formulário de entrada
        </button>
      </div>
      {detail && currentItem && (
        <ItemDetail
          item={currentItem}
          board={board}
          close={() => setDetail(null)}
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
      {formUrl && (
        <Modal title="Formulário público" close={() => setFormUrl("")}>
          <div className="modal-body">
            <p>
              Quem tiver este link pode enviar uma solicitação. Nenhum dado do
              quadro é exposto.
            </p>
            <input readOnly value={formUrl} />
            <button
              className="primary"
              onClick={() =>
                act(
                  () => navigator.clipboard.writeText(formUrl),
                  "Link copiado.",
                )
              }
            >
              Copiar link
            </button>
            <button
              className="secondary"
              onClick={() =>
                act(async () => {
                  await api(`/boards/${board.id}/form`, { method: "DELETE" });
                  setFormUrl("");
                }, "Formulário desativado.")
              }
            >
              Desativar formulário
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
function QuickAdd({ add }: { add: (name: string) => Promise<unknown> }) {
  const [name, setName] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      className="quick-add"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim() || busy) return;
        setBusy(true);
        act(async () => {
          await add(name.trim());
          setName("");
        }).finally(() => setBusy(false));
      }}
    >
      <Plus size={15} />
      <input
        aria-label="Nome do novo item"
        placeholder="Adicionar item…"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      {name && (
        <button disabled={busy}>{busy ? "Salvando…" : "Adicionar"}</button>
      )}
    </form>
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
              ...(type === "formula" ? { formula: expression } : {}),
              ...(type === "relation" ? { targetBoardId } : {}),
              ...(type === "mirror"
                ? { relationColumnId, mirrorColumnId }
                : {}),
            };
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
            <option value="number">Número / moeda</option>
            <option value="date">Data</option>
            <option value="checkbox">Checkbox</option>
            <option value="link">Link</option>
            <option value="formula">Fórmula aritmética</option>
            <option value="relation">Relação com outro quadro</option>
            <option value="mirror">Espelhamento de um item relacionado</option>
          </select>
        </label>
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
export function Calendar({
  items,
  open,
  event,
}: {
  items: Item[];
  open: (id: string) => void;
  event?: Board;
}) {
  const [month, setMonth] = useState(
    () => event?.eventStart ? new Date(event.eventStart + "T12:00:00-03:00") : new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const y = month.getFullYear(),
    m = month.getMonth(),
    offset = (new Date(y, m, 1).getDay() + 6) % 7,
    days = new Date(y, m + 1, 0).getDate();
  return (
    <section className="calendar">
      <header>
        <button
          className="secondary small"
          onClick={() => setMonth(new Date(y, m - 1, 1))}
        >
          Anterior
        </button>
        <h2>
          {month.toLocaleDateString("pt-BR", {
            month: "long",
            year: "numeric",
          })}
        </h2>
        <button
          className="secondary small"
          onClick={() => setMonth(new Date(y, m + 1, 1))}
        >
          Próximo
        </button>
      </header>
      <div className="calendar-grid">
        {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d) => (
          <strong key={d}>{d}</strong>
        ))}
        {Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, n) => {
          const day = n - offset + 1,
            date = `${y}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          return (
            <div className={day < 1 || day > days ? "outside" : ""} key={n}>
              {day > 0 && day <= days && (
                <>
                  <span>{day}</span>
                  {event?.eventStart && event?.eventEnd && date >= event.eventStart && date <= event.eventEnd && <span className="confirmed-event">{event.name} · data confirmada</span>}
                  {items
                    .filter((i) => i.due === date)
                    .map((i) => (
                      <button
                        className={statusClass(i.status)}
                        key={i.id}
                        onClick={() => open(i.id)}
                      >
                        {i.name}
                      </button>
                    ))}
                </>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
function Gantt({ items, open }: { items: Item[]; open: (id: string) => void }) {
  const dated = items.filter((i) => i.start && i.due);
  if (!dated.length)
    return (
      <Empty title="Adicione início e prazo aos itens">
        O cronograma e o caminho crítico aparecem aqui.
      </Empty>
    );
  const first = Math.min(...dated.map((i) => Date.parse(i.start))),
    last = Math.max(...dated.map((i) => Date.parse(i.due))),
    range = Math.max(86400000, last - first + 86400000);
  let critical: string[] = [];
  try {
    critical = criticalPath(dated);
  } catch {}
  return (
    <div className="gantt">
      <div className="section-heading">
        <h3>Cronograma de entregas</h3>
        <span>Contorno vermelho: caminho crítico · ◆ marco sem duração</span>
      </div>
      <header>
        <span>Item</span>
        <span>
          {dateLabel(new Date(first).toISOString().slice(0, 10))} —{" "}
          {dateLabel(new Date(last).toISOString().slice(0, 10))}
        </span>
      </header>
      {dated.map((i) => (
        <div className="gantt-row" key={i.id}>
          <button onClick={() => open(i.id)}>{i.name}</button>
          <div className="gantt-track">
            <button
              title={`${i.start} a ${i.due}`}
              aria-label={"Abrir " + i.name}
              onClick={() => open(i.id)}
              className={
                statusClass(i.status) +
                (critical.includes(i.id) ? " critical" : "")
              }
              style={{
                left: ((Date.parse(i.start) - first) / range) * 100 + "%",
                width:
                  Math.max(
                    2,
                    ((Date.parse(i.due) - Date.parse(i.start) + 86400000) /
                      range) *
                      100,
                  ) + "%",
              }}
            >
              {i.start === i.due ? "◆" : dateLabel(i.due)}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
function Dashboard({ items, board }: { items: Item[]; board: Board }) {
  const module = board.module;
  const { state } = useData();
  const totalValue = items.reduce(
      (a, i) => a + (Number(i.values.valor) || 0),
      0,
    ),
    forecast = items.reduce(
      (a, i) =>
        a +
        ((Number(i.values.valor) || 0) *
          Math.min(100, Math.max(0, Number(i.values.chance) || 0))) /
          100,
      0,
    );
  return (
    <>
      <div className="stat-grid dashboard-stats">
        {[
          { label: "Total de itens", value: String(items.length) },
          { label: "Progresso", value: percent(items) + "%" },
          {
            label:
              module === "crm" ? "Valor em oportunidades" : "Tempo registrado",
            value:
              module === "crm"
                ? money(totalValue)
                : (items.reduce((a, i) => a + i.minutes, 0) / 60).toFixed(1) +
                  " h",
          },
          {
            label:
              module === "crm"
                ? "Previsão ponderada"
                : module === "service"
                  ? "SLAs vencidos"
                  : "Estimativa total",
            value:
              module === "crm"
                ? money(forecast)
                : module === "service"
                  ? String(items.filter((i) => slaBreached(i, board)).length)
                  : items.reduce((a, i) => a + i.estimate, 0) + " h",
          },
        ].map((s) => (
          <article className="stat-card" key={s.label}>
            <div>{s.label}</div>
            <strong>{s.value}</strong>
          </article>
        ))}
      </div>
      <div className="chart-grid">
        {module === "crm" && (
          <article className="chart-card">
            <h3>Meta de receita</h3>
            <strong>
              {money(
                items
                  .filter(
                    (i) => i.status === "Feito" || i.group === "Ganhos",
                  )
                  .reduce((sum, i) => sum + (Number(i.values.valor) || 0), 0),
              )}{" "}
              / {money(board.goal ?? 0)}
            </strong>
            <p className="hint">
              Configure a meta nas configurações do quadro. Negócios concluídos
              ou no grupo Ganhos contam como receita realizada.
            </p>
          </article>
        )}
        {module === "dev" && <Burndown items={items} />}
        <article className="chart-card">
          <h3>Trabalho por status</h3>
          {statuses.map((s) => (
            <div className="bar-chart-row" key={s}>
              <span>{s}</span>
              <div>
                <i
                  className={statusClass(s)}
                  style={{
                    width:
                      (items.length
                        ? (items.filter((i) => i.status === s).length /
                            items.length) *
                          100
                        : 0) + "%",
                  }}
                />
              </div>
              <strong>{items.filter((i) => i.status === s).length}</strong>
            </div>
          ))}
        </article>
        <article className="chart-card">
          <h3>Distribuição da equipe</h3>
          {state.members
            .filter((m) => m.active)
            .map((m) => (
              <div className="bar-chart-row" key={m.id}>
                <span>{m.name.split(" ")[0]}</span>
                <div>
                  <i
                    style={{
                      background: "#7464ed",
                      width:
                        (items.length
                          ? (items.filter((i) => i.owner === m.id).length /
                              items.length) *
                            100
                          : 0) + "%",
                    }}
                  />
                </div>
                <strong>{items.filter((i) => i.owner === m.id).length}</strong>
              </div>
            ))}
        </article>
        {module === "dev" && (
          <article className="chart-card">
            <h3>Sprints e velocidade entregue</h3>
            {[...new Set(items.map((i) => i.sprint).filter(Boolean))].map(
              (s) => (
                <div className="restore-row" key={s}>
                  <span>{s}</span>
                  <strong>
                    {items
                      .filter((i) => i.sprint === s && i.status === "Feito")
                      .reduce((a, i) => a + i.estimate, 0)}{" "}
                    /{" "}
                    {items
                      .filter((i) => i.sprint === s)
                      .reduce((a, i) => a + i.estimate, 0)}{" "}
                    h
                  </strong>
                </div>
              ),
            )}
            <small>
              Estimativas em horas; soma das entregas concluídas por sprint.
            </small>
          </article>
        )}
      </div>
    </>
  );
}
function Workload({ items }: { items: Item[] }) {
  const { state } = useData();
  return (
    <div className="chart-card workload">
      <h3>Capacidade da equipe</h3>
      <p className="hint">
        Estimativa restante dos itens filtrados em relação à capacidade semanal.
        Ajuste o período no planejamento antes de comparar.
      </p>
      {state.members
        .filter((m) => m.active)
        .map((m) => {
          const assigned = items.filter(
              (i) => i.owner === m.id && i.status !== "Feito",
            ),
            hours = assigned.reduce(
              (a, i) => a + Math.max(0, i.estimate - i.minutes / 60),
              0,
            ),
            pct = m.capacity ? (hours / m.capacity) * 100 : 0;
          return (
            <div className="workload-row" key={m.id}>
              <Avatar name={m.name} />
              <strong>{m.name}</strong>
              <span>{assigned.length} itens</span>
              <div className="capacity-track">
                <i
                  style={{
                    width: Math.min(100, pct) + "%",
                    background: pct > 100 ? "#dd695d" : "#7464ed",
                  }}
                />
              </div>
              <span className={pct > 100 ? "late" : ""}>
                {hours.toFixed(1)} / {m.capacity} h
              </span>
            </div>
          );
        })}
    </div>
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
        <p>Quando algo mudar, dê o próximo passo automaticamente.</p>
        {state.automations
          .filter((a) => a.boardId === board.id)
          .map((a) => (
            <div className="automation-row" key={a.id}>
              <Zap size={18} />
              <div>
                <strong>{a.name}</strong>
                <small>
                  {a.trigger} · {a.action}: {a.value}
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
                  {new Date(run.createdAt).toLocaleString("pt-BR", {timeZone:"America/Sao_Paulo"})} ·{" "}
                  {run.reason ?? run.error ?? "Ação concluída"}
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
