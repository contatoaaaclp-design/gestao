import { useState } from "react";
import type { Board } from "../shared/model";
import { useData } from "./data";
import { Modal } from "./ui";
export function CommandPalette({ close, openBoard, navigate, search, create }: { close: () => void; openBoard: (board: Board) => void; navigate: (page: string) => void; search: () => void; create: () => void }) {
  const { state } = useData(); const [query, setQuery] = useState("");
  const commands = [{ name: "Buscar demandas em todos os quadros", run: search }, { name: "Criar item no quadro atual", run: create },
    ...[{ name: "Minhas demandas", page: "mine" }, { name: "Caixa de entrada", page: "inbox" }, { name: "Calendário", page: "calendar" }, { name: "Configurações", page: "settings" }].map(c => ({ name: c.name, run: () => navigate(c.page) })),
    ...state.boards.filter(b => !b.archived).map(b => ({ name: `Abrir ${b.name}`, run: () => openBoard(b) }))];
  const matches = commands.filter(c => c.name.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR"))).slice(0, 15);
  return <Modal title="Comandos rápidos" close={close}><div className="modal-body command-palette"><label>Buscar comando ou quadro<input autoFocus value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && matches[0]) { e.preventDefault(); close(); matches[0].run(); } }} placeholder="Digite para buscar…" /></label>
    <p className="hint">Enter executa o primeiro resultado. Tab navega pelas opções. Esc fecha.</p>{matches.map(c => <button className="search-result" key={c.name} onClick={() => { close(); c.run(); }}>{c.name}</button>)}{!matches.length && <p>Nenhum comando encontrado.</p>}
  </div></Modal>;
}
