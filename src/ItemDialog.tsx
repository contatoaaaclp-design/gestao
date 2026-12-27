import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { Board, Item } from "../shared/model";
import { useData } from "./data";
import { Modal } from "./ui";
const ItemDetail = lazy(() =>
  import("./ItemDetail").then((m) => ({ default: m.ItemDetail })),
);

export function ItemDialog({
  board,
  itemId,
  close,
}: {
  board: Board;
  itemId: string;
  close: () => void;
}) {
  const { state, demo, api } = useData();
  const returnFocus = useRef(document.activeElement as HTMLElement | null);
  const [remote, setRemote] = useState<Item | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const local = state.items.find(
    (i) => i.boardId === board.id && i.id === itemId,
  );
  useEffect(() => {
    const controller = new AbortController();
    setRemote(null);
    setError("");
    if (demo || local) return;
    api<Item>(`/boards/${board.id}/items/${itemId}`, {
      signal: controller.signal,
    })
      .then((item) => {
        if (!controller.signal.aborted) setRemote(item);
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(
            e instanceof Error ? e.message : "Não foi possível abrir o item.",
          );
      });
    return () => controller.abort();
  }, [board.id, itemId, demo, api, attempt, !!local]);
  const item = local ?? (remote?.id === itemId ? remote : null);
  if (!error && item && !item.deleted)
    return (
      <Suspense fallback={<p role="status">Abrindo item…</p>}>
        <ItemDetail
          key={item.id}
          item={item}
          board={board}
          close={close}
          returnFocus={returnFocus.current}
        />
      </Suspense>
    );
  return (
    <Modal
      title="Detalhes do item"
      close={close}
      returnFocus={returnFocus.current}
    >
      <div className="modal-body">
        {error || (demo && !item) || item?.deleted ? (
          <>
            <p role="alert">{error || "Item não encontrado ou removido."}</p>
            {!demo && (
              <button onClick={() => setAttempt((n) => n + 1)}>
                Tentar novamente
              </button>
            )}
          </>
        ) : (
          <p role="status">Carregando item…</p>
        )}
      </div>
    </Modal>
  );
}
