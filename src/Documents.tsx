import { useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import { Plus, FileText } from "lucide-react";
import { useData } from "./data";
import { type Board, type Document as WorkDocument } from "../shared/model";
import { Empty, act, download } from "./ui";
export function toBase64(bytes: Uint8Array) {
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
}
export function fromBase64(value: string) {
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
}
export function Documents({ board }: { board: Board }) {
  const { state, put } = useData();
  const docs = state.documents.filter((d) => d.boardId === board.id);
  const [active, setActive] = useState("");
  const selected = docs.find((d) => d.id === active) ?? docs[0];
  return (
    <div className="documents">
      <aside>
        <header>
          <strong>Documentos</strong>
          <button
            className="icon"
            aria-label="Novo documento"
            onClick={() =>
              act(async () => {
                const d: WorkDocument = {
                  id: crypto.randomUUID(),
                  boardId: board.id,
                  title: "Novo documento",
                  content: "",
                  updatedAt: new Date().toISOString(),
                };
                await put("documents", d);
                setActive(d.id);
              })
            }
          >
            <Plus size={18} />
          </button>
        </header>
        {docs.map((d) => (
          <button
            className={selected?.id === d.id ? "selected" : ""}
            key={d.id}
            onClick={() => setActive(d.id)}
          >
            <FileText size={16} />
            {d.title}
          </button>
        ))}
      </aside>
      {selected ? (
        <Editor key={selected.id} document={selected} />
      ) : (
        <Empty title="Ideias merecem um espaço">
          Crie um documento para organizar notas e conhecimento da equipe.
        </Empty>
      )}
    </div>
  );
}
function Editor({ document: d }: { document: WorkDocument }) {
  const { put, demo } = useData();
  const ydoc = useRef(new Y.Doc());
  const [text, setText] = useState(""),
    [title, setTitle] = useState(d.title),
    [dirty, setDirty] = useState(false),
    [saving, setSaving] = useState(false);
  useEffect(() => {
    if (d.content) {
      try {
        Y.applyUpdate(ydoc.current, fromBase64(d.content));
      } catch {}
    }
    setText(ydoc.current.getText("content").toString());
  }, [d.content]);
  useEffect(() => () => ydoc.current.destroy(), []);
  function edit(value: string) {
    const t = ydoc.current.getText("content");
    const previous = t.toString();
    let start = 0;
    while (
      start < previous.length &&
      start < value.length &&
      previous[start] === value[start]
    )
      start++;
    let end = 0;
    while (
      end < previous.length - start &&
      end < value.length - start &&
      previous[previous.length - 1 - end] === value[value.length - 1 - end]
    )
      end++;
    ydoc.current.transact(() => {
      t.delete(start, previous.length - start - end);
      t.insert(start, value.slice(start, value.length - end));
    });
    setText(value);
    setDirty(true);
  }
  async function save() {
    setSaving(true);
    try {
      await put("documents", {
        ...d,
        title: title.trim() || "Sem título",
        content: toBase64(Y.encodeStateAsUpdate(ydoc.current)),
        updatedAt: new Date().toISOString(),
      });
      setDirty(false);
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="document-editor">
      <header>
        <input
          aria-label="Título do documento"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setDirty(true);
          }}
        />
        <button
          className="secondary small"
          onClick={() => download(title + ".txt", text)}
        >
          Exportar
        </button>
        <button
          className="primary small"
          disabled={!dirty || saving}
          onClick={() => act(save)}
        >
          {saving ? "Salvando…" : dirty ? "Salvar" : "Salvo"}
        </button>
      </header>
      <p className="hint">
        Texto colaborativo com mesclagem de alterações. Clique em Salvar para
        compartilhar sua edição.
      </p>
      <textarea
        aria-label="Conteúdo do documento"
        value={text}
        onChange={(e) => edit(e.target.value)}
        placeholder="Uma ideia, um plano, uma nova possibilidade…"
      />
      <footer>
        {text.length} caracteres ·{" "}
        {demo ? "Documento local" : "Atualizações recebidas em tempo real"}
      </footer>
    </section>
  );
}
