import { initializeApp } from "firebase/app";
import { dataErrorMessage } from "../shared/errors";
import { visibleRefresh } from "./visible-refresh";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import {
  collection,
  doc,
  documentId,
  getFirestore,
  limit,
  orderBy,
  query,
  startAfter,
} from "firebase/firestore";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  canAccess,
  canEditBoard,
  canEditItem,
  canReviewProposal,
  dependsOnCycle,
  type Activity,
  type Attachment,
  type Automation,
  type Board,
  type Comment,
  type Item,
  type Member,
  type Notification,
  type Proposal,
  type Team,
  type Document as WorkDocument,
} from "../shared/model";
import { clearDrafts, draftStorage } from "./drafts";
import { subscribePages } from "./paged-subscription";
import { demoMembers, seed } from "./seed";
import { reschedulePlan, type DateChange } from "../shared/dependencies";
import { Modal, dateLabel } from "./ui";
import { clearOffline, saveOffline, pruneOffline, readOffline, offlineStorage } from "./offline-cache";
import { itemSnapshot } from "../shared/weekly";
import { recordPerformance } from "./performance";
import { observeSnapshot as onSnapshot } from "./observe-snapshot";
type Collections = {
  boards: Board;
  items: Item;
  members: Member;
  teams: Team;
  comments: Comment;
  automations: Automation;
  documents: WorkDocument;
  activities: Activity;
  proposals: Proposal;
  notifications: Notification;
  attachments: Attachment;
};
type State = { [K in keyof Collections]: Collections[K][] };
const empty: State = {
  boards: [],
  items: [],
  members: [],
  teams: [],
  comments: [],
  automations: [],
  documents: [],
  activities: [],
  proposals: [],
  notifications: [],
  attachments: [],
};
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
export const configured = !!firebaseConfig.apiKey && !!firebaseConfig.projectId;
const app = configured ? initializeApp(firebaseConfig) : undefined;
const auth = app ? getAuth(app) : undefined;
export const db = app ? getFirestore(app) : undefined;
const storageKey = "gestao-demo-v1";
function initialDemo(): State {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) return { ...empty, ...JSON.parse(saved) };
  } catch {
    /* no persisted demo */
  }
  return { ...empty, ...seed(), members: demoMembers };
}
type Context = {
  state: State;
  demo: boolean;
  user: User | null;
  member?: Member;
  loading: boolean;
  error: string;
  activeBoard: string;
  setActiveBoard: (id: string) => void;
  itemsLoading: boolean;
  boardsLoading: boolean;
  itemsError: string;
  online: boolean;
  enterDemo: () => void;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  put: <K extends keyof Collections>(
    kind: K,
    value: Collections[K],
  ) => Promise<void>;
  api: <T = unknown>(path: string, options?: RequestInit) => Promise<T>;
  refresh: () => void;
};
const DataContext = createContext<Context>(null!);
export function DataProvider({ children }: { children: ReactNode }) {
  const [scheduleReview, setScheduleReview] = useState<{ changes: DateChange[]; canApply: boolean; choose: (choice: "single" | "chain" | "cancel") => void } | null>(null);
  const [demo, setDemo] = useState(false),
    [state, setState] = useState<State>(empty),
    [user, setUser] = useState<User | null>(null),
    [loading, setLoading] = useState(configured),
    [error, setError] = useState(""),
    [activeBoard, setActiveBoard] = useState(""),
    [revision, setRevision] = useState(0);
  const pendingItems = useRef(new Set<string>());
  const sessionGeneration = useRef(0);
  const [boardsLoading, setBoardsLoading] = useState(true);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  const [itemLoad, setItemLoad] = useState({
    boardId: "",
    loading: true,
    error: "",
  });
  const member = demo
    ? demoMembers[0]
    : state.members.find((m) => m.id === user?.uid);
  useEffect(() => {
    if (!demo && user)
      api("/session", { method: "POST" })
        .then(() => setRevision((n) => n + 1))
        .catch(() => {
          /* invitation error is shown by the access screen */
        });
  }, [user?.uid, demo]);
  useEffect(() => {
    if (auth) {
      let priorUid = auth.currentUser?.uid;
      return onAuthStateChanged(auth, (u) => {
        if (priorUid !== u?.uid) sessionGeneration.current++;
        if (priorUid && priorUid !== u?.uid) { clearDrafts(draftStorage()); clearOffline(offlineStorage()); setState(empty); setActiveBoard(""); setBoardsLoading(true); }
        priorUid = u?.uid;
        setUser(u);
        setLoading(false);
      });
    }
  }, []);
  useEffect(() => {
    if (demo) {
      localStorage.setItem(storageKey, JSON.stringify(state));
    }
  }, [state, demo]);
  useEffect(() => {
    if (demo || !user || !db) return;
    setLoading(true);
    const off = onSnapshot(
      doc(db, "members", user.uid),
      (snapshot) => {
        if (!snapshot.exists() || !snapshot.data().active) {
          clearOffline(offlineStorage());
          setState(empty);
          setError(
            "Seu acesso ainda não foi liberado. Peça um convite ao administrador.",
          );
          setLoading(false);
          return;
        }
        const self = { ...snapshot.data(), id: user.uid } as Member;
        setState((s) => {
          const boards=s.boards.filter(b=>canAccess(b,self.id,self.role,self.teamIds)),allowed=new Set(boards.map(b=>b.id));
          return {...s,boards,items:s.items.filter(i=>allowed.has(i.boardId)),comments:s.comments.filter(i=>allowed.has(i.boardId)),attachments:s.attachments.filter(i=>allowed.has(i.boardId)),activities:s.activities.filter(i=>allowed.has(i.boardId)),documents:s.documents.filter(i=>allowed.has(i.boardId)),automations:s.automations.filter(i=>allowed.has(i.boardId)),notifications:s.notifications.filter(i=>i.userId===self.id&&allowed.has(i.boardId)),proposals:s.proposals.filter(p=>{const b=boards.find(b=>b.id===p.boardId);return!!b&&(p.userId===self.id||canReviewProposal(b,self,p.userId,p.department ?? String(p.payload?.department ?? "")));}),members:[...s.members.filter(m=>m.id!==self.id),self]};
        });
        setError("");
        setLoading(false);
      },
      (e) => {
        setError(
          dataErrorMessage(e, "Não foi possível verificar seu acesso. Confira a conexão e a configuração do Firebase."),
        );
        setLoading(false);
      },
    );
    return off;
  }, [user, demo, revision]);
  useEffect(() => {
    if (!demo || !online || !member || !activeBoard) return;
    const board = state.boards.find(b=>b.id===activeBoard);
    if (board) try { saveOffline(localStorage,member,board,state.items.filter(i=>i.boardId===board.id)); } catch { /* storage unavailable */ }
  }, [demo,online,activeBoard,state.items]);
  useEffect(() => {
    if (demo || !online || !member?.active || boardsLoading) return;
    try { pruneOffline(localStorage,member,state.boards); } catch { /* storage unavailable */ }
  }, [demo,online,member?.id,member?.active,member?.role,JSON.stringify(member?.teamIds),boardsLoading,JSON.stringify(state.boards.map(b=>[b.id,b.updatedAt]))]);
  useEffect(() => {
    if (demo || !db || !member?.active || !user) return;
    const fail = (e: Error) =>
      setError(
        dataErrorMessage(e, "Não foi possível atualizar os dados. Confira a conexão e as permissões do projeto."),
      );
    const offs = [
      onSnapshot(
        collection(db, "teams"),
        (snapshot) =>
          setState((old) => ({
            ...old,
            teams: snapshot.docs.map(
              (d) => ({ ...d.data(), id: d.id }) as Team,
            ),
          })),
        fail,
      ),
      onSnapshot(
        collection(db, "members"),
        (s) =>
          setState((old) => ({
            ...old,
            members: s.docs.map((d) => d.id===user.uid ? old.members.find(m=>m.id===user.uid)??({ ...d.data(), id: d.id } as Member) : ({ ...d.data(), id: d.id } as Member)),
          })),
        fail,
      ),
    ];
    let disposed = false;
    const boardOffs: (() => void)[] = [];
    setBoardsLoading(true);
    api<Board[]>("/boards")
      .then((boards) => {
        if (disposed) return;
        setBoardsLoading(false);
        const allowed = new Set(boards.map((b) => b.id));
        setState((old) => ({
          ...old,
          boards,
          items: old.items.filter((i) => allowed.has(i.boardId)),
          comments: old.comments.filter((i) => allowed.has(i.boardId)),
          documents: old.documents.filter((i) => allowed.has(i.boardId)),
          activities: old.activities.filter((i) => allowed.has(i.boardId)),
          attachments: old.attachments.filter((i) => allowed.has(i.boardId)),
          automations: old.automations.filter((i) => allowed.has(i.boardId)),
        }));
        for (const board of boards)
          boardOffs.push(
            onSnapshot(
              doc(db!, "boards", board.id),
              (snapshot) => {
                if (snapshot.exists())
                  setState((old) => ({
                    ...old,
                    boards: old.boards.map((b) =>
                      b.id === board.id
                        ? ({ ...snapshot.data(), id: snapshot.id } as Board)
                        : b,
                    ),
                  }));
              },
              () =>
                setState((old) => ({
                  ...old,
                  boards: old.boards.filter((b) => b.id !== board.id),
                  items: old.items.filter((i) => i.boardId !== board.id),
                })),
            ),
          );
      })
      .catch((e) => {
        if (!disposed) {
          setBoardsLoading(false);
          fail(e);
        }
      });
    return () => {
      disposed = true;
      offs.forEach((off) => off());
      boardOffs.forEach((off) => off());
    };
  }, [
    demo,
    member?.active,
    member?.role,
    revision,
    user?.uid,
    JSON.stringify(member?.teamIds ?? []),
  ]);
  // Content edits do not change access. Recreating the signal subscription on
  // every board revision used to trigger another full inbox read after writes.
  const inboxAccess = JSON.stringify(state.boards.map(b => [b.id, b.visibility, b.memberIds, b.teamIds, b.accessPolicy, b.department, b.readOnly]));
  useEffect(() => {
    if (demo || !db || !member?.active || !user) return;
    let disposed = false;
    const refresh = visibleRefresh(async () => {
      const inbox = await api<{ proposals: Proposal[]; notifications: Notification[] }>("/inbox");
      if (!disposed) setState(old => ({ ...old, ...inbox }));
    }, error => {
      if (!disposed) setError(dataErrorMessage(error, "Não foi possível atualizar a caixa de entrada."));
    });
    const off = onSnapshot(doc(db, "inboxSignals", user.uid), () => refresh.invalidate(), error => {
      // The periodic fallback remains active if a signal cannot be subscribed.
      if (!disposed) setError(dataErrorMessage(error, "Não foi possível acompanhar a caixa de entrada em tempo real."));
    });
    return () => { disposed = true; off(); refresh.stop(); };
  }, [demo, user?.uid, member?.active, member?.role, member?.department, JSON.stringify(member?.teamIds ?? []), inboxAccess, revision]);
  useEffect(() => {
    if (demo || !db || !activeBoard || !member?.active) return;
    const kinds = ["automations", "documents"] as const;
    const offs = kinds.map((kind) => {
      const q = query(
        collection(db!, "boards", activeBoard, kind),
        orderBy(
          kind === "automations"
            ? "name"
            : kind === "documents"
              ? "updatedAt"
              : "createdAt",
          "desc",
        ),
        limit(100),
      );
      return onSnapshot(
        q,
        (s) =>
          setState((old) => ({
            ...old,
            [kind]: [
              ...old[kind].filter((record) => record.boardId !== activeBoard),
              ...s.docs.map((d) => ({ ...d.data(), id: d.id })),
            ],
          })),
        (e) =>
          setError(
            dataErrorMessage(e, "Não foi possível carregar o quadro. Confira a conexão e as permissões do projeto."),
          ),
      );
    });
    return () => offs.forEach((off) => off());
  }, [demo, activeBoard, member?.active, user?.uid]);
  useEffect(() => {
    if (demo || !db || !activeBoard || !member?.active) return;
    setItemLoad({ boardId: activeBoard, loading: true, error: "" });
    if (!online) {
      setItemLoad({
        boardId: activeBoard,
        loading: false,
        error: state.items.some(i=>i.boardId===activeBoard) ? "" : "Sem conexão. Este quadro não está disponível offline.",
      });
      return;
    }
    return subscribePages<Item>(
      (after, next, fail) =>
        onSnapshot(
          query(
            collection(db!, "boards", activeBoard, "items"),
            orderBy(documentId()),
            ...(after ? [startAfter(after)] : []),
            limit(100),
          ),
          { includeMetadataChanges: true },
          (snapshot) => {
            // Cached results alone cannot prove that a page is complete.
            if (!snapshot.metadata.fromCache)
              next(
                snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as Item),
              );
          },
          fail,
        ),
      (rows, complete) => {
        if (complete) {
          const board = state.boards.find(b=>b.id===activeBoard);
          if (board && member) try { saveOffline(localStorage,member,board,rows); } catch { /* storage unavailable */ }
          setState((old) => ({
            ...old,
            items: [
              ...old.items.filter((i) => i.boardId !== activeBoard),
              ...rows,
            ],
          }));
        }
        setItemLoad({ boardId: activeBoard, loading: !complete, error: "" });
      },
      (e) =>
        setItemLoad({
          boardId: activeBoard,
          loading: false,
          error: dataErrorMessage(e, "Não foi possível carregar todos os itens. Tente novamente para consultar o quadro completo."),
        }),
    );
  }, [demo, activeBoard, member?.active, user?.uid, revision, online]);
  const relationTargets = JSON.stringify([
    ...new Set(
      state.boards
        .find((b) => b.id === activeBoard)
        ?.columns.filter((c) => c.type === "relation")
        .map((c) => c.targetBoardId)
        .filter((v): v is string => !!v && v !== activeBoard) ?? [],
    ),
  ]);
  useEffect(() => {
    if (demo || !db || !member?.active) return;
    const offs = (JSON.parse(relationTargets) as string[])
      .slice(0, 5)
      .map((boardId) =>
        onSnapshot(
          query(
            collection(db!, "boards", boardId, "items"),
            orderBy("updatedAt", "desc"),
            limit(100),
          ),
          (snapshot) =>
            setState((old) => ({
              ...old,
              items: [
                ...old.items.filter((i) => i.boardId !== boardId),
                ...snapshot.docs.map(
                  (d) => ({ ...d.data(), id: d.id }) as Item,
                ),
              ],
            })),
          () =>
            setState((old) => ({
              ...old,
              items: old.items.filter((i) => i.boardId !== boardId),
            })),
        ),
      );
    return () => offs.forEach((off) => off());
  }, [demo, member?.active, relationTargets]);
  const api = useCallback(
    async <T,>(path: string, options: RequestInit = {}): Promise<T> => {
      const started = performance.now();
      if (!navigator.onLine)
        throw Error(
          "Sem conexão. Reconecte-se à internet para concluir esta operação.",
        );
      if (!user) throw Error("Entre com sua conta para usar esta integração.");
      const token = await user.getIdToken();
      const res = await fetch("/api/v1" + path, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...options.headers,
        },
      });
      const body = (await res.json()) as { error?: string };
      recordPerformance(`api:${options.method ?? "GET"}:${path.split("/")[1]}`, started);
      if (!res.ok) throw Error(body.error ?? "Falha na operação.");
      const decision = path.match(/^\/proposals\/([^/]+)\/(approve|reject)$/);
      if (options.method === "POST" && decision && ["approved", "rejected", "expired"].includes((body as {state?: string}).state ?? ""))
        setState(old => ({ ...old, proposals: old.proposals.filter(p => p.id !== decision[1]) }));
      if (options.method === "PUT" && path.startsWith("/notifications/")) {
        const notification = JSON.parse(String(options.body)) as Notification;
        setState(old => ({ ...old, notifications: old.notifications.map(n => n.id === notification.id ? { ...n, read: notification.read } : n) }));
      }
      if (
        options.method && options.method !== "GET" && /^\/boards\/[^/]+$/.test(path)
      )
        setRevision((n) => n + 1);
      return body as T;
    },
    [user],
  );
  async function put<K extends keyof Collections>(
    kind: K,
    value: Collections[K],
  ) {
    if (!member) throw Error("Acesso não autorizado.");
    if (!navigator.onLine) throw Error("Offline: a edição está bloqueada até reconectar.");
    let schedule: DateChange[] = [];
    if (kind === "items") {
      const item = value as Item;
      const previous = state.items.find(i => i.id === item.id && i.boardId === item.boardId);
      if (previous?.due && item.due && previous.due !== item.due) {
        const payload = { itemId: item.id, item, expectedUpdatedAt: item.expectedUpdatedAt ?? previous.updatedAt };
        const preview = demo ? { changes: reschedulePlan(state.items.filter(i => i.boardId === item.boardId), item.id, item.due), revision: 0, canApply: true } : await api<{changes:DateChange[];revision:number;canApply:boolean}>(`/boards/${item.boardId}/reschedule`, { method: "POST", body: JSON.stringify(payload) });
        if (preview.changes.length) {
          const choice = await new Promise<"single" | "chain" | "cancel">(resolve => setScheduleReview({ changes: preview.changes, canApply: preview.canApply, choose: resolve }));
          setScheduleReview(null);
          if (choice === "cancel") throw Error("Reprogramação cancelada. Nenhuma data foi alterada.");
          if (choice === "chain") {
            if (!demo) { await api(`/boards/${item.boardId}/reschedule`, { method: "POST", body: JSON.stringify({ ...payload, apply: true, revision: preview.revision }) }); return; }
            schedule = preview.changes;
          }
        }
      }
    }
    if (demo) {
      const v = value as unknown as { boardId?: string; id: string };
      const board =
        kind === "boards"
          ? (state.boards.find(b=>b.id===value.id)??value as Board)
          : state.boards.find((b) => b.id === v.boardId);
      if (board && !canAccess(board, member.id, member.role, member.teamIds))
        throw Error("Sem acesso a este quadro.");
      if (
        kind === "items" &&
        board &&
        !canEditItem(board, value as Item, member)
      )
        throw Error("Demanda em modo de leitura.");
      if (kind === "items" && board?.accessPolicy && member.role !== "admin") {
        const item = value as Item;
        const prior = state.items.find((i) => i.id === item.id && i.boardId === item.boardId);
        if (prior && item.department !== prior.department && item.department !== member.department)
          throw Error("Uma diretoria não reatribui demandas direto para outra. Proponha a transferência na tela do item para a diretoria de destino confirmar na caixa dela.");
      }
      if (kind === "boards" && !canEditBoard(board!, member))
        throw Error("Quadro em modo de leitura.");
      if (kind === "items") {
        const item = value as Item;
        if (dependsOnCycle(state.items, item.id, item.dependencies))
          throw Error("Estas dependências criam um ciclo.");
      }
      setState((old) => ({
        ...old,
        [kind]: [...old[kind].filter((x) => x.id !== value.id).map(x => {
          const change = schedule.find(c => c.id === x.id);
          return change ? { ...x, start: change.start, due: change.due, updatedAt: new Date().toISOString() } : x;
        }), value],
        activities:
          kind === "items"
            ? [
                ...old.activities,
                ...schedule.map(c => ({ id: crypto.randomUUID(), boardId: v.boardId!, itemId: c.id, text: `Reprogramação confirmada: ${c.beforeDue || "a definir"} → ${c.due || "a definir"}`, author: member.name, createdAt: new Date().toISOString() })),
                {
                  id: crypto.randomUUID(),
                  boardId: v.boardId!,
                  itemId: v.id,
                  text: "Item atualizado",
                  changeKind: old.items.some(i=>i.id===v.id) ? "updated" : "created",
                  ...(old.items.find(i=>i.id===v.id) ? {before:itemSnapshot(old.items.find(i=>i.id===v.id)!)} : {}),
                  after:itemSnapshot(value as Item),
                  author: member.name,
                  createdAt: new Date().toISOString(),
                },
              ]
            : old.activities,
      }));
      return;
    }
    const boardId = (value as unknown as { boardId?: string }).boardId;
    const path =
      kind === "boards"
        ? `/boards/${value.id}`
        : kind === "notifications"
          ? `/notifications/${value.id}`
          : kind === "teams"
            ? `/teams/${value.id}`
            : kind === "members"
              ? `/members/${value.id}`
              : `/boards/${boardId}/${kind}/${value.id}`;
    const prior =
      kind === "items" ? state.items.find((i) => i.id === value.id && i.boardId === boardId) : undefined;
    const expected =
      kind === "items"
        ? ((value as Item).expectedUpdatedAt ?? prior?.updatedAt)
        : undefined;
    const key = `${kind}/${boardId ?? ""}/${value.id}`;
    if (pendingItems.current.has(key)) throw Error("Uma alteração deste registro já está sendo salva.");
    pendingItems.current.add(key);
    const generation = sessionGeneration.current;
    // Existing items can be shown immediately; authorization and version checks
    // still happen on the server. A newer listener result wins over rollback.
    const optimistic = kind === "items" && prior ? value as Item : undefined;
    if (optimistic) setState(old => ({ ...old, items: old.items.map(i => i.id === optimistic.id && i.boardId === optimistic.boardId ? optimistic : i) }));
    try {
      const saved = await api<Collections[K]>(path, {
        method: "PUT",
        body: JSON.stringify(value),
        headers: expected ? { "If-Match": expected } : {},
      });
      if (kind === "items" && saved?.id && generation === sessionGeneration.current) {
        const item = saved as Item;
        setState(old => {
          const viewer = old.members.find(m => m.id === member.id);
          const board = old.boards.find(b => b.id === item.boardId);
          if (!viewer?.active || !board || !canAccess(board, viewer.id, viewer.role, viewer.teamIds)) return old;
          return { ...old, items: old.items.some(i => i.id === item.id && i.boardId === item.boardId)
            ? old.items.map(i => i.id === item.id && i.boardId === item.boardId && (i === optimistic || i.updatedAt <= item.updatedAt) ? item : i)
            : [...old.items, item] };
        });
      }
    } catch (error) {
      if (optimistic && prior && generation === sessionGeneration.current) setState(old => ({ ...old, items: old.items.map(i => i === optimistic ? prior : i) }));
      throw error;
    } finally {
      pendingItems.current.delete(key);
    }
  }
  return (
    <DataContext.Provider
      value={{
        state,
        demo,
        user,
        member,
        online,
        loading,
        boardsLoading: !demo && boardsLoading,
        error,
        activeBoard,
        setActiveBoard,
        itemsLoading:
          !demo && (itemLoad.boardId !== activeBoard || itemLoad.loading),
        itemsError:
          !demo && itemLoad.boardId === activeBoard ? itemLoad.error : "",
        enterDemo: () => {
          sessionGeneration.current++;
          setState(initialDemo());
          setDemo(true);
        },
        login: async () => {
          sessionGeneration.current++;
          if (!auth)
            throw Error("Configure o Firebase para entrar com Google.");
          setDemo(false);
          setState(empty);
          try {
            await signInWithPopup(auth, new GoogleAuthProvider());
          } catch (e) {
            const code = (e as { code?: string }).code;
            throw Error(
              code === "auth/popup-closed-by-user"
                ? "Login cancelado."
                : code === "auth/popup-blocked"
                  ? "Permita a janela de login do Google no seu navegador."
                  : "Não foi possível entrar com Google. Confira a conexão e a configuração do projeto.",
            );
          }
        },
        logout: async () => {
          sessionGeneration.current++;
          clearOffline(offlineStorage());
          if (auth) await signOut(auth);
          clearDrafts(draftStorage());
          clearOffline(offlineStorage());
          setDemo(false);
          setState(empty);
          setError("");
          setActiveBoard("");
        },
        put,
        api,
        refresh: () => {
          setError("");
          setRevision((n) => n + 1);
        },
      }}
    >
      {children}
      {member && !online && <div role="status" className="offline-banner">offline — dados de {(() => { const storage = offlineStorage(); const stamp = storage ? readOffline(storage,member.id).boards.find(e=>e.board.id===activeBoard)?.savedAt : ""; return stamp ? new Date(stamp).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"}) : "horário a confirmar"; })()} · edição bloqueada até reconectar</div>}
      {scheduleReview && <Modal title="Revisar reprogramação dos sucessores" close={() => scheduleReview.choose("cancel")} wide><div className="modal-body"><p>As datas definidas serão deslocadas pelo mesmo intervalo. Datas ausentes continuam a definir.</p><ul>{scheduleReview.changes.map(c => <li key={c.id}>{c.name}: {c.beforeStart ? dateLabel(c.beforeStart) : "início a definir"} / {c.beforeDue ? dateLabel(c.beforeDue) : "prazo a definir"} → {c.start ? dateLabel(c.start) : "início a definir"} / {c.due ? dateLabel(c.due) : "prazo a definir"}</li>)}</ul><button onClick={() => scheduleReview.choose("cancel")}>Cancelar alteração</button><button onClick={() => scheduleReview.choose("single")}>Salvar só o predecessor</button><button className="primary" disabled={!scheduleReview.canApply} onClick={() => scheduleReview.choose("chain")}>Confirmar reprogramação</button></div></Modal>}
    </DataContext.Provider>
  );
}
export const useData = () => useContext(DataContext);
