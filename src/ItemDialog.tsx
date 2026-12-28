import { useEffect, useRef, useState } from "react";
import { canEditItem, type Board, type Item } from "../shared/model";
import { useData } from "./data";
import { Modal, act } from "./ui";
import { ItemDetail } from "./ItemDetail";

export function ItemDialog({
  board,
  itemId,
  close,
  navigate,
}: {
  board: Board;
  itemId: string;
  close: () => void;
  navigate?: (id: string) => void;
}) {
  const { state, demo, api, put, member } = useData();
  const returnFocus = useRef(document.activeElement as HTMLElement | null);
  const [remote, setRemote] = useState<Item | null>(null);
  const [error, setError] = useState("");
  const [restored, setRestored] = useState<Item | null>(null);
  const local = state.items.find(
    (i) => i.boardId === board.id && i.id === itemId,
  );
  const hasLocal = !!local;
  useEffect(() => {
    if (demo || hasLocal) return;
    const controller = new AbortController();
    // One fetch per direct link: a trashed or missing item is a stable final
    // state, never a retry loop.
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
  }, [board.id, itemId, demo, api, hasLocal]);
  const item = restored ?? local ?? (remote?.id === itemId ? remote : null);
  if (item && !item.deleted)
    return (
      <ItemDetail
        key={item.id}
        item={item}
        board={board}
        close={close}
        returnFocus={returnFocus.current}
        navigate={navigate}
      />
    );
  const canRestore = !!item && !!member && canEditItem(board, item, member);
  return (
    <Modal
      title="Detalhes do item"
      close={close}
      returnFocus={returnFocus.current}
    >
      <div className="modal-body">
        {item?.deleted ? (
          <>
            <p role="alert">
              Este item está na lixeira: “{item.name}”. Ele não aparece no
              quadro até ser restaurado.
            </p>
            {canRestore ? (
              <button
                className="primary"
                onClick={() =>
                  act(async () => {
                    const next = {
                      ...item,
                      deleted: false,
                      archived: false,
                      updatedAt: new Date().toISOString(),
                    };
                    await put("items", next);
                    setRestored(next);
                  }, "Item restaurado.")
                }
              >
                Restaurar item
              </button>
            ) : (
              <p className="hint">
                Sua diretoria não pode restaurar este item; peça à diretoria
                responsável ou à mesa.
              </p>
            )}{" "}
            <button onClick={close}>Voltar ao quadro</button>
          </>
        ) : error || demo ? (
          <>
            <p role="alert">{error || "Item não encontrado."}</p>
            <button onClick={close}>Voltar ao quadro</button>
          </>
        ) : (
          <p role="status">Carregando item…</p>
        )}
      </div>
    </Modal>
  );
}
