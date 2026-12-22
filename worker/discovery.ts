import { columnText } from "../shared/columns";
import { DB, HttpError } from "./db";
import { type Actor } from "./auth";
import { type Board, type Item, canAccess } from "../shared/model";
export type SearchHit = {
  id: string;
  boardId: string;
  boardName: string;
  name: string;
  kind: "item" | "finance" | "board" | "deadline" | "meeting";
  date?: string;
  department?: string;
};
type Cursor = { boardId: string; boardAfter: string; after: string };
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export async function discoveryPage(db: DB, actor: Actor, url: URL) {
  const calendar = url.pathname.endsWith("/calendar");
  const query = normalize((url.searchParams.get("q") ?? "").trim());
  if (!calendar && (query.length < 2 || query.length > 120))
    throw new HttpError(400, "Digite entre 2 e 120 caracteres.");
  let cursor: Cursor = { boardId: "", boardAfter: "", after: "" };
  if (url.searchParams.get("cursor")) {
    try {
      const decoded = JSON.parse(atob(url.searchParams.get("cursor")!));
      for (const key of ["boardId", "boardAfter", "after"] as const) {
        if (
          typeof decoded[key] !== "string" ||
          !/^[\w-]{0,180}$/.test(decoded[key])
        )
          throw Error();
      }
      cursor = decoded;
    } catch {
      throw new HttpError(400, "Cursor inválido.");
    }
  }
  const board = cursor.boardId
    ? await db.get<Board>(`boards/${cursor.boardId}`)
    : (await db.scan<Board>("boards", 1, cursor.boardAfter))[0];
  if (!board) return { items: [] as SearchHit[], next: "" };
  const items: SearchHit[] = [];
  let next: Cursor = { boardId: "", boardAfter: board.id, after: "" };
  if (
    canAccess(board, actor.uid, actor.member.role, actor.member.teamIds) &&
    (!calendar || !board.archived)
  ) {
    if (!calendar && !cursor.after && normalize(board.name).includes(query))
      items.push({
        id: board.id,
        boardId: board.id,
        boardName: board.name,
        name: board.name,
        kind: "board",
      });
    const financial =
      board.accessPolicy === "mesa" && board.id.endsWith("-financeiro");
    const rows = await db.scan<any>(
      `boards/${board.id}/${financial ? "finance" : "items"}`,
      100,
      cursor.after,
    );
    for (const item of rows) {
      if (item.deleted || item.archived) continue;
      if (calendar) {
        const department = item.department || board.department || "";
        if (
          url.searchParams.get("department") &&
          department !== url.searchParams.get("department")
        )
          continue;
        if (item.due)
          items.push({
            id: item.id,
            boardId: board.id,
            boardName: board.name,
            name: item.name,
            kind: "deadline",
            date: item.due,
            department,
          });
        if (item.meetingDate)
          items.push({
            id: item.id,
            boardId: board.id,
            boardName: board.name,
            name: item.name,
            kind: "meeting",
            date: item.meetingDate,
            department,
          });
        continue;
      }
      const text = financial
        ? `${item.description} ${item.category} ${item.event}`
        : `${item.name} ${item.description} ${Object.values(item.values ?? {}).join(" ")} ${board.columns.map(c => columnText(c, item.values?.[c.id])).join(" ")}`;
      if (normalize(text).includes(query))
        items.push({
          id: item.id,
          boardId: board.id,
          boardName: board.name,
          name: financial ? item.description : item.name,
          kind: financial ? "finance" : "item",
        });
    }
    if (rows.length === 100)
      next = {
        boardId: board.id,
        boardAfter: cursor.boardAfter,
        after: rows.at(-1)!.id,
      };
  }
  return { items, next: btoa(JSON.stringify(next)) };
}
