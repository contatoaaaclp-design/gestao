import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  signOut,
  type User,
} from "firebase/auth";
import {
  getFirestore,
  collection,
  onSnapshot,
  query,
  orderBy,
  limit,
  where,
  or,
  doc,
} from "firebase/firestore";
import {
  type Board,
  type Item,
  type Member,
  type Team,
  type Comment,
  type Automation,
  type Document as WorkDocument,
  type Activity,
  type Proposal,
  type Notification,
  type Attachment,
  canAccess,
  dependsOnCycle,
} from "../shared/model";
import { seed, demoMembers } from "./seed";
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
const db = app ? getFirestore(app) : undefined;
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
  pageSize: number;
  more: () => void;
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
  const [demo, setDemo] = useState(false),
    [state, setState] = useState<State>(empty),
    [user, setUser] = useState<User | null>(null),
    [loading, setLoading] = useState(configured),
    [error, setError] = useState(""),
    [activeBoard, setActiveBoard] = useState(""),
    [pageSize, setPageSize] = useState(100),
    [revision, setRevision] = useState(0);
  const member = demo
    ? demoMembers[0]
    : state.members.find((m) => m.id === user?.uid);
  useEffect(() => {
    if (auth)
      return onAuthStateChanged(auth, (u) => {
        setUser(u);
        setLoading(false);
      });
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
          setState(empty);
          setError(
            "Seu acesso ainda não foi liberado. Peça um convite ao administrador.",
          );
          setLoading(false);
          return;
        }
        const self = { ...snapshot.data(), id: user.uid } as Member;
        setState((s) => ({
          ...s,
          members: [...s.members.filter((m) => m.id !== self.id), self],
        }));
        setError("");
        setLoading(false);
      },
      (e) => {
        setError(
          "Não foi possível verificar seu acesso. Confira a conexão e a configuração do Firebase.",
        );
        setLoading(false);
      },
    );
    return off;
  }, [user, demo, revision]);
  useEffect(() => {
    if (demo || !db || !member?.active || !user) return;
    const fail = (e: Error) =>
      setError(
        "Não foi possível atualizar os dados. Confira a conexão e as permissões do projeto.",
      );
    const base = collection(db, "boards");
    const bq =
      member.role === "admin"
        ? query(base, orderBy("name"))
        : query(
            base,
            or(
              where("visibility", "==", "team"),
              where("memberIds", "array-contains", user.uid),
              ...(member.teamIds?.length
                ? [where("teamIds", "array-contains-any", member.teamIds)]
                : []),
            ),
            orderBy("name"),
          );
    const offs = [
      onSnapshot(
        bq,
        (s) => {
          const boards = s.docs.map(
            (d) => ({ ...d.data(), id: d.id }) as Board,
          );
          const allowed = new Set(boards.map((b) => b.id));
          setState((old) => ({
            ...old,
            boards,
            items: old.items.filter((i) => allowed.has(i.boardId)),
            comments: old.comments.filter((i) => allowed.has(i.boardId)),
            automations: old.automations.filter((i) => allowed.has(i.boardId)),
            documents: old.documents.filter((i) => allowed.has(i.boardId)),
            activities: old.activities.filter((i) => allowed.has(i.boardId)),
            attachments: old.attachments.filter((i) => allowed.has(i.boardId)),
          }));
        },
        fail,
      ),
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
            members: s.docs.map((d) => ({ ...d.data(), id: d.id }) as Member),
          })),
        fail,
      ),
      onSnapshot(
        query(
          collection(db, "notifications"),
          where("userId", "==", user.uid),
          orderBy("createdAt", "desc"),
          limit(50),
        ),
        (s) =>
          setState((old) => ({
            ...old,
            notifications: s.docs.map(
              (d) => ({ ...d.data(), id: d.id }) as Notification,
            ),
          })),
        fail,
      ),
      onSnapshot(
        query(
          collection(db, "proposals"),
          where("userId", "==", user.uid),
          where("state", "==", "pending"),
          limit(50),
        ),
        (s) =>
          setState((old) => ({
            ...old,
            proposals: s.docs.map(
              (d) => ({ ...d.data(), id: d.id }) as Proposal,
            ),
          })),
        fail,
      ),
    ];
    return () => offs.forEach((off) => off());
  }, [
    demo,
    member?.active,
    member?.role,
    user?.uid,
    JSON.stringify(member?.teamIds ?? []),
  ]);
  useEffect(() => {
    setPageSize(100);
  }, [activeBoard]);
  useEffect(() => {
    if (demo || !db || !activeBoard || !member?.active) return;
    const kinds = [
      "items",
      "comments",
      "automations",
      "documents",
      "activities",
      "attachments",
    ] as const;
    const offs = kinds.map((kind) => {
      const q = query(
        collection(db!, "boards", activeBoard, kind),
        orderBy(
          kind === "items"
            ? "updatedAt"
            : kind === "automations"
              ? "name"
              : kind === "documents"
                ? "updatedAt"
                : "createdAt",
          "desc",
        ),
        limit(kind === "items" ? pageSize : 100),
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
        () =>
          setError(
            "Não foi possível carregar o quadro. Confira a conexão e as permissões do projeto.",
          ),
      );
    });
    return () => offs.forEach((off) => off());
  }, [demo, activeBoard, member?.active, pageSize]);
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
  async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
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
    if (!res.ok) throw Error(body.error ?? "Falha na operação.");
    return body as T;
  }
  async function put<K extends keyof Collections>(
    kind: K,
    value: Collections[K],
  ) {
    if (!member) throw Error("Acesso não autorizado.");
    if (demo) {
      const v = value as unknown as { boardId?: string; id: string };
      const board =
        kind === "boards"
          ? (value as Board)
          : state.boards.find((b) => b.id === v.boardId);
      if (board && !canAccess(board, member.id, member.role, member.teamIds))
        throw Error("Sem acesso a este quadro.");
      if (kind === "items") {
        const item = value as Item;
        if (dependsOnCycle(state.items, item.id, item.dependencies))
          throw Error("Estas dependências criam um ciclo.");
      }
      setState((old) => ({
        ...old,
        [kind]: [...old[kind].filter((x) => x.id !== value.id), value],
        activities:
          kind === "items"
            ? [
                ...old.activities,
                {
                  id: crypto.randomUUID(),
                  boardId: v.boardId!,
                  itemId: v.id,
                  text: "Item atualizado",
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
      kind === "items" ? state.items.find((i) => i.id === value.id) : undefined;
    const expected =
      kind === "items"
        ? ((value as Item).expectedUpdatedAt ?? prior?.updatedAt)
        : undefined;
    await api(path, {
      method: "PUT",
      body: JSON.stringify(value),
      headers: expected ? { "If-Match": expected } : {},
    });
  }
  return (
    <DataContext.Provider
      value={{
        state,
        demo,
        user,
        member,
        loading,
        error,
        activeBoard,
        setActiveBoard,
        pageSize,
        more: () => setPageSize((n) => n + 100),
        enterDemo: () => {
          setState(initialDemo());
          setDemo(true);
        },
        login: async () => {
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
          if (auth) await signOut(auth);
          setDemo(false);
          setState(empty);
          setError("");
          setActiveBoard("");
        },
        put,
        api,
        refresh: () => setRevision((n) => n + 1),
      }}
    >
      {children}
    </DataContext.Provider>
  );
}
export const useData = () => useContext(DataContext);
