import { MarineItemTools } from "./Marine";
import { departments, marine } from "../shared/marine";
import { useEffect, useState } from "react";
import {
  Send,
  Clock,
  Paperclip,
  Plus,
  Trash2,
  Archive,
  Copy,
  ExternalLink,
  Play,
  Square,
  FileText,
} from "lucide-react";
import {
  type Item,
  type Board,
  type Status,
  type Priority,
  statuses,
  priorities,
  newItem,
  dependsOnCycle,
  overdue,
  canEditItem,
} from "../shared/model";
import { useData } from "./data";
import { RelationCell } from "./RelationCell";
import { ContactCommunication } from "./ContactCommunication";
import { Modal, Avatar, act, emit, download, money } from "./ui";
export function ItemDetail({
  item,
  board,
  close,
}: {
  item: Item;
  board: Board;
  close: () => void;
}) {
  const { state, put, member, api, demo } = useData();
  const [draft, setDraft] = useState(item),
    [text, setText] = useState(""),
    [tab, setTab] = useState("updates"),
    [busy, setBusy] = useState(false),
    [elapsed, setElapsed] = useState(0),
    [running, setRunning] = useState(false),
    [minutes, setMinutes] = useState(""),
    [subtask, setSubtask] = useState(""),
    [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) setDraft(item);
  }, [item.updatedAt, dirty]);
  useEffect(() => {
    if (!running) return;
    const started = Date.now() - elapsed * 1000;
    const interval = setInterval(
      () => setElapsed(Math.floor((Date.now() - started) / 1000)),
      1000,
    );
    return () => clearInterval(interval);
  }, [running]);
  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      if (running) {
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", before);
    return () => window.removeEventListener("beforeunload", before);
  }, [running]);
  async function save() {
    if (dependsOnCycle(state.items, draft.id, draft.dependencies))
      throw Error("Estas dependências criam um ciclo.");
    setBusy(true);
    try {
      await put("items", {
        ...draft,
        expectedUpdatedAt: draft.updatedAt,
        updatedAt: new Date().toISOString(),
      });
      setDirty(false);
      emit("Item salvo.");
    } finally {
      setBusy(false);
    }
  }
  const patch = (p: Partial<Item>) => {
    setDirty(true);
    setDraft((d) => ({ ...d, ...p }));
  };
  const activity = state.activities
    .filter((a) => a.itemId === item.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const comments = state.comments
    .filter((c) => c.itemId === item.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return (
    <Modal title="Detalhes do item" close={close} wide>
      <div className="detail-body">
        {dirty && draft.updatedAt !== item.updatedAt && (
          <p className="error-banner">
            Outra pessoa alterou este item. Seu rascunho foi mantido; reabra o
            item para revisar a versão atual antes de salvar.
          </p>
        )}
        {!canEditItem(board,item,member!) && <p className="info-banner">Leitura: demanda de outra diretoria.</p>}
        <fieldset className="marine-edit-fields" disabled={!canEditItem(board,item,member!)}>
        <div className="detail-top">
          <span className="tag">{board.name}</span>
          <div>
            <button
              className="icon"
              title="Duplicar item"
              onClick={() =>
                act(async () => {
                  const copy = {
                    ...draft,
                    id: crypto.randomUUID(),
                    name: draft.name + " (cópia)",
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString(),
                  };
                  await put("items", copy);
                }, "Item duplicado.")
              }
            >
              <Copy size={17} />
            </button>
            <button
              className="icon"
              title="Arquivar item"
              onClick={() =>
                act(async () => {
                  await put("items", {
                    ...item,
                    archived: true,
                    updatedAt: new Date().toISOString(),
                  });
                  close();
                }, "Item arquivado.")
              }
            >
              <Archive size={17} />
            </button>
            <button
              className="icon danger"
              title="Mover para lixeira"
              onClick={() =>
                act(async () => {
                  await put("items", {
                    ...item,
                    deleted: true,
                    updatedAt: new Date().toISOString(),
                  });
                  close();
                }, "Item movido para a lixeira.")
              }
            >
              <Trash2 size={17} />
            </button>
          </div>
        </div>
        <input
          className="detail-title"
          aria-label="Nome do item"
          value={draft.name}
          onChange={(e) => patch({ name: e.target.value })}
          maxLength={240}
        />
        {board.accessPolicy && <label>Pessoa responsável (sem criar conta)<input list="marine-people" value={draft.responsiblePerson ?? ""} placeholder="a confirmar" onChange={e=>patch({responsiblePerson:e.target.value})}/><datalist id="marine-people">{marine.officers.map(([role,name])=><option key={name} value={name}>{role}</option>)}</datalist></label>}
        {board.accessPolicy && <label>Diretoria<select aria-label="Diretoria" value={draft.department ?? ""} onChange={e=>patch({department:e.target.value})}><option value="">a confirmar</option>{departments.map(d=><option key={d}>{d}</option>)}</select></label>}
        {board.id === "marine-2027-atas" && <label>Data da reunião (opcional)<input type="date" value={draft.meetingDate ?? ""} onChange={e=>patch({meetingDate:e.target.value})}/></label>}
        <div className="form-grid">
          <label>
            Status
            <select
              value={draft.status}
              onChange={(e) => patch({ status: e.target.value as Status })}
            >
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Responsável
            <select
              value={draft.owner}
              onChange={(e) => patch({ owner: e.target.value })}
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
          </label>
          <label>
            Prioridade
            <select
              value={draft.priority}
              onChange={(e) => patch({ priority: e.target.value as Priority })}
            >
              {priorities.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label>
            Grupo
            <select
              value={draft.group}
              onChange={(e) => patch({ group: e.target.value })}
            >
              {board.groups.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
          <label>
            Início
            <input
              type="date"
              value={draft.start}
              onChange={(e) => patch({ start: e.target.value })}
            />
          </label>
          <label>
            Prazo
            <input
              type="date"
              value={draft.due}
              onChange={(e) => patch({ due: e.target.value })}
            />
          </label>
          <label>
            Estimativa (horas)
            <input
              type="number"
              min="0"
              step="0.5"
              value={draft.estimate}
              onChange={(e) => patch({ estimate: Number(e.target.value) })}
            />
          </label>
          {board.module === "dev" && (
            <>
              <label>
                Sprint
                <input
                  value={draft.sprint ?? ""}
                  onChange={(e) => patch({ sprint: e.target.value })}
                  placeholder="Sprint 01"
                />
              </label>
              <label>
                Tipo
                <select
                  value={draft.kind ?? "Tarefa"}
                  onChange={(e) => patch({ kind: e.target.value })}
                >
                  {["Épico", "História", "Tarefa", "Bug", "Release"].map(
                    (k) => (
                      <option key={k}>{k}</option>
                    ),
                  )}
                </select>
              </label>
              <label>
                Issue / pull request
                <input
                  type="url"
                  value={draft.githubUrl ?? ""}
                  onChange={(e) => patch({ githubUrl: e.target.value })}
                  placeholder="https://github.com/…"
                />
              </label>
            </>
          )}
          {board.module === "crm" && (
            <>
              <label>
                Tipo de registro
                <select
                  value={draft.kind ?? "Oportunidade"}
                  onChange={(e) => patch({ kind: e.target.value })}
                >
                  {[
                    "Lead",
                    "Contato",
                    "Empresa",
                    "Oportunidade",
                    "Atividade",
                  ].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <label>
                E-mail do contato
                <input
                  type="email"
                  value={String(draft.values.email ?? "")}
                  onChange={(e) =>
                    patch({
                      values: { ...draft.values, email: e.target.value },
                    })
                  }
                />
              </label>
            </>
          )}
          {board.module === "service" && (
            <label>
              SLA de resolução (horas de expediente)
              <input
                type="number"
                min="1"
                value={draft.slaHours ?? 24}
                onChange={(e) => patch({ slaHours: Number(e.target.value) })}
              />
            </label>
          )}
          {board.columns
            .filter((c) => c.type !== "formula")
            .map((c) => (
              <label key={c.id}>
                {c.name}
                {c.type === "relation" || c.type === "mirror" ? (
                  <RelationCell
                    board={board}
                    item={draft}
                    column={c}
                    change={(value) =>
                      patch({ values: { ...draft.values, [c.id]: value } })
                    }
                  />
                ) : c.type === "checkbox" ? (
                  <input
                    type="checkbox"
                    checked={!!draft.values[c.id]}
                    onChange={(e) =>
                      patch({
                        values: { ...draft.values, [c.id]: e.target.checked },
                      })
                    }
                  />
                ) : (
                  <input
                    type={
                      c.type === "number"
                        ? "number"
                        : c.type === "date"
                          ? "date"
                          : c.type === "link"
                            ? "url"
                            : "text"
                    }
                    value={String(draft.values[c.id] ?? "")}
                    onChange={(e) =>
                      patch({
                        values: {
                          ...draft.values,
                          [c.id]:
                            c.type === "number"
                              ? Number(e.target.value)
                              : e.target.value,
                        },
                      })
                    }
                  />
                )}
              </label>
            ))}
        </div>
        {board.accessPolicy && <MarineItemTools board={board} item={item}/>}
        <label>
          Descrição
          <textarea
            rows={4}
            value={draft.description}
            onChange={(e) => patch({ description: e.target.value })}
            placeholder="Contexto, links e tudo que sua equipe precisa saber…"
          />
        </label>
        <label>
          Dependências{" "}
          <select
            multiple
            value={draft.dependencies}
            onChange={(e) =>
              patch({
                dependencies: Array.from(
                  e.target.selectedOptions,
                  (o) => o.value,
                ),
              })
            }
          >
            {state.items
              .filter(
                (i) => i.boardId === board.id && i.id !== item.id && !i.deleted,
              )
              .map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
          </select>
          <small>
            Selecione os itens que precisam ser entregues antes deste. Ctrl/Cmd
            permite múltipla seleção.
          </small>
        </label>
        <div className="detail-save">
          <button
            className="primary"
            disabled={busy || !draft.name.trim()}
            onClick={() => act(save)}
          >
            {busy ? "Salvando…" : "Salvar alterações"}
          </button>
          {board.module === "crm" && (
            <button
              className="secondary"
              onClick={() =>
                download(
                  "proposta.txt",
                  `PROPOSTA COMERCIAL\n\n${draft.name}\nEmpresa: ${draft.values.empresa ?? ""}\nValor: ${money(Number(draft.values.valor) || 0)}\n\n${draft.description}\n\nCondições: preencher antes do envio.\n`,
                )
              }
            >
              <FileText size={16} /> Exportar proposta
            </button>
          )}
        </div>
        </fieldset>
        <nav className="detail-tabs">
          {[
            ["updates", "Atualizações"],
            ["subtasks", "Subtarefas"],
            ["time", "Tempo"],
            ["files", "Arquivos"],
            ["history", "Histórico"],
            ...(board.module === "crm"
              ? [["communication", "Comunicação"]]
              : []),
          ].map(([id, name]) => (
            <button
              key={id}
              className={tab === id ? "active" : ""}
              onClick={() => setTab(id)}
            >
              {name}
            </button>
          ))}
        </nav>
        {tab === "communication" ? (
          <ContactCommunication
            email={String(draft.values.email ?? "")}
            name={draft.name}
          />
        ) : tab === "updates" ? (
          <>
            {board.module === "service" && !!board.cannedResponses?.length && (
              <label>
                Resposta rápida
                <select
                  aria-label="Resposta padronizada"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) setText(e.target.value);
                    e.target.value = "";
                  }}
                >
                  <option value="">Selecionar resposta</option>
                  {board.cannedResponses.map((response, n) => (
                    <option key={n} value={response}>
                      {response.slice(0, 100)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <form
              className="comment-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (!text.trim()) return;
                act(async () => {
                  await put("comments", {
                    id: crypto.randomUUID(),
                    boardId: board.id,
                    itemId: item.id,
                    text: text.trim(),
                    author: member!.name,
                    createdAt: new Date().toISOString(),
                  });
                  setText("");
                });
              }}
            >
              <Avatar name={member!.name} />
              <textarea
                aria-label="Escrever atualização"
                placeholder="Compartilhe uma atualização… Use @nome para mencionar."
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={10000}
              />
              <button
                className="primary small"
                disabled={!text.trim()}
                aria-label="Enviar atualização"
              >
                <Send size={17} />
              </button>
            </form>
            {comments.map((c) => (
              <article className="comment" key={c.id}>
                <Avatar name={c.author} />
                <div>
                  <strong>{c.author}</strong>
                  <small>{new Date(c.createdAt).toLocaleString("pt-BR", {timeZone:"America/Sao_Paulo"})}</small>
                  <p>{c.text}</p>
                </div>
              </article>
            ))}
            {!comments.length && (
              <p className="hint">
                A conversa começa aqui. Compartilhe o próximo passo com a
                equipe.
              </p>
            )}
          </>
        ) : tab === "subtasks" ? (
          <>
            <form
              className="quick-add"
              onSubmit={(e) => {
                e.preventDefault();
                act(async () => {
                  await put("items", {
                    ...newItem(board.id, subtask, item.group),
                    parentId: item.id,
                    department: item.department ?? board.department ?? member?.department ?? "",
                  });
                  setSubtask("");
                });
              }}
            >
              <Plus size={17} />
              <input
                required
                placeholder="Nova subtarefa…"
                value={subtask}
                onChange={(e) => setSubtask(e.target.value)}
              />
              <button disabled={!subtask.trim()}>Adicionar</button>
            </form>
            {state.items
              .filter((i) => i.parentId === item.id && !i.deleted)
              .map((i) => (
                <div className="restore-row" key={i.id}>
                  <span>{i.name}</span>
                  <select disabled={!canEditItem(board,i,member!)}
                    value={i.status}
                    onChange={(e) =>
                      act(() =>
                        put("items", {
                          ...i,
                          status: e.target.value as Status,
                          updatedAt: new Date().toISOString(),
                        }),
                      )
                    }
                  >
                    {statuses.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
              ))}
          </>
        ) : tab === "time" ? (
          <div className="time-panel">
            <Clock size={25} />
            <strong>
              {Math.floor(item.minutes / 60)}h {item.minutes % 60}min
              registrados
            </strong>
            <div className="timer">
              {String(Math.floor(elapsed / 3600)).padStart(2, "0")}:
              {String(Math.floor(elapsed / 60) % 60).padStart(2, "0")}:
              {String(elapsed % 60).padStart(2, "0")}
            </div>
            {running ? (
              <button
                className="secondary"
                onClick={() =>
                  act(async () => {
                    await put("items", {
                      ...item,
                      minutes:
                        item.minutes + Math.max(1, Math.ceil(elapsed / 60)),
                      updatedAt: new Date().toISOString(),
                    });
                    setRunning(false);
                    setElapsed(0);
                  }, "Tempo registrado.")
                }
              >
                <Square size={16} /> Parar e registrar
              </button>
            ) : (
              <button
                className="primary"
                onClick={() => {
                  setRunning(true);
                  setElapsed(0);
                }}
              >
                <Play size={16} /> Iniciar cronômetro
              </button>
            )}
            <form
              className="time-manual"
              onSubmit={(e) => {
                e.preventDefault();
                act(async () => {
                  await put("items", {
                    ...item,
                    minutes: item.minutes + Number(minutes),
                    updatedAt: new Date().toISOString(),
                  });
                  setMinutes("");
                }, "Tempo registrado.");
              }}
            >
              <input
                type="number"
                min="1"
                required
                placeholder="Minutos"
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
              />
              <button className="secondary">Adicionar tempo</button>
            </form>
            <small>Mantenha o item aberto durante o cronômetro.</small>
          </div>
        ) : tab === "files" ? (
          <Files item={item} />
        ) : (
          <div className="activity-list">
            {activity.map((a) => (
              <article key={a.id}>
                <span className="summary-dot" />
                <div>
                  <strong>{a.author}</strong>
                  <p>{a.text}</p>
                  <small>{new Date(a.createdAt).toLocaleString("pt-BR", {timeZone:"America/Sao_Paulo"})}</small>
                </div>
              </article>
            ))}
            {!activity.length && (
              <p className="hint">
                As próximas alterações serão registradas aqui.
              </p>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
function Files({ item }: { item: Item }) {
  const { api, demo, state } = useData();
  const [busy, setBusy] = useState(false);
  async function upload(f: File) {
    if (demo)
      throw Error("Anexos reais exigem Firebase e Supabase configurados.");
    if (f.size > 10 * 1024 * 1024) throw Error("O limite por arquivo é 10 MB.");
    setBusy(true);
    try {
      const result = await api<{
        id: string;
        uploadUrl: string;
        token: string;
      }>(`/boards/${item.boardId}/items/${item.id}/files`, {
        method: "POST",
        body: JSON.stringify({ name: f.name, size: f.size, type: f.type }),
      });
      const res = await fetch(result.uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Type": f.type || "application/octet-stream",
          "x-upsert": "false",
        },
        body: f,
      });
      if (!res.ok) throw Error("Não foi possível enviar o arquivo.");
      await api(
        `/boards/${item.boardId}/items/${item.id}/files/${result.id}/complete`,
        { method: "POST" },
      );
      emit("Arquivo enviado.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="files-panel">
      <label className="upload-zone">
        <Paperclip size={24} />
        <strong>{busy ? "Enviando…" : "Adicionar um arquivo"}</strong>
        <span>Até 10 MB · armazenamento privado</span>
        <input
          type="file"
          disabled={busy}
          onChange={(e) => {
            if (e.target.files?.[0]) act(() => upload(e.target.files![0]));
            e.target.value = "";
          }}
        />
      </label>
      {state.attachments
        .filter((a) => a.itemId === item.id)
        .map((a) => (
          <button
            className="attachment-row"
            key={a.id}
            onClick={() =>
              act(async () => {
                const r = await api<{ url: string }>(
                  `/boards/${item.boardId}/items/${item.id}/files/${a.id}`,
                );
                window.location.assign(r.url);
              })
            }
          >
            <Paperclip size={17} />
            <span>{a.name}</span>
            <small>{Math.ceil(a.size / 1024)} KB</small>
            <ExternalLink size={15} />
          </button>
        ))}
    </div>
  );
}
