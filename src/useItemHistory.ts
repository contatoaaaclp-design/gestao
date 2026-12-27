import { useEffect, useRef, useState } from "react";
import {
  collection,
  documentId,
  limit,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { db, useData } from "./data";
import { observeSnapshot as onSnapshot } from "./observe-snapshot";
import type { Activity, Attachment, Comment, Item } from "../shared/model";
type Records = {
  comments: Comment;
  activities: Activity;
  attachments: Attachment;
};
const sort = <T extends { createdAt: string; id: string }>(rows: T[]) =>
  rows.sort(
    (a, b) =>
      b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
  );

export function useItemHistory<K extends keyof Records>(
  kind: K,
  item: Item,
  enabled = true,
) {
  const { state, demo, api } = useData();
  const [rows, setRows] = useState<Records[K][]>([]);
  const [next, setNext] = useState("");
  const [loading, setLoading] = useState(!demo);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const paged = useRef(false),
    generation = useRef(0),
    busy = useRef(false);
  useEffect(() => {
    generation.current++;
    const current = generation.current;
    setRows([]);
    setNext("");
    setError("");
    paged.current = false;
    busy.current = false;
    if (demo || !enabled || !db) {
      setLoading(false);
      return;
    }
    setLoading(true);
    return onSnapshot(
      query(
        collection(db, "boards", item.boardId, kind),
        where("itemId", "==", item.id),
        orderBy("createdAt", "desc"),
        orderBy(documentId(), "desc"),
        limit(31),
      ),
      { includeMetadataChanges: true },
      (snapshot) => {
        if (generation.current !== current || snapshot.metadata.fromCache)
          return;
        const head = snapshot.docs
          .slice(0, 30)
          .map((d) => ({ ...d.data(), id: d.id }) as Records[K]);
        setRows((previous) =>
          sort([
            ...new Map(
              [...previous, ...head].map((row) => [row.id, row]),
            ).values(),
          ]),
        );
        if (!paged.current) {
          const last = head.at(-1);
          setNext(
            snapshot.size > 30 && last
              ? btoa(JSON.stringify({ date: last.createdAt, id: last.id }))
              : "",
          );
        }
        setLoading(busy.current);
        setError("");
      },
      () => {
        setLoading(false);
        setError("Não foi possível carregar este histórico. Tente novamente.");
      },
    );
  }, [kind, item.id, item.boardId, demo, enabled, attempt]);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  async function more() {
    if (!next || busy.current) return;
    const current = generation.current;
    busy.current = true;
    setLoading(true);
    setError("");
    try {
      const page = await api<{ items: Records[K][]; next: string }>(
        `/boards/${item.boardId}/items/${item.id}/${kind}?cursor=${encodeURIComponent(next)}`,
      );
      if (generation.current !== current) return;
      paged.current = true;
      setRows((previous) =>
        sort([
          ...new Map(
            [...previous, ...page.items].map((row) => [row.id, row]),
          ).values(),
        ]),
      );
      setNext(page.next);
    } catch (e) {
      if (generation.current === current)
        setError(
          e instanceof Error
            ? e.message
            : "Não foi possível carregar os registros anteriores.",
        );
    } finally {
      if (generation.current === current) {
        busy.current = false;
        setLoading(false);
      }
    }
  }
  return {
    rows: demo
      ? sort(
          (state[kind] as Records[K][]).filter(
            (row) => row.boardId === item.boardId && row.itemId === item.id,
          ),
        )
      : rows,
    loading,
    error,
    hasMore: !!next,
    more,
    retry: () => setAttempt((n) => n + 1),
  };
}
