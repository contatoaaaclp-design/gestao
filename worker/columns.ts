import { z } from "zod";
import { replaceOption } from "../shared/columns";
import type { Board, Item } from "../shared/model";
import { DB, HttpError, id, now } from "./db";
import { boardAccess, boardWrite, type Actor } from "./auth";

export async function categoryRoute(request: Request, db: DB, actor: Actor, path: string) {
  const match = path.match(/^\/boards\/([\w-]+)\/columns\/([\w-]+)\/options\/([\w-]+)$/);
  if (!match) return null;
  const board = await boardAccess(db, actor, match[1]); boardWrite(actor, board);
  const version = await db.versioned<Board>(`boards/${board.id}`);
  const column = board.columns.find(c => c.id === match[2]);
  const option = column?.options?.find(o => o.id === match[3]);
  if (!column || !option || !["select", "tags"].includes(column.type)) throw new HttpError(404, "Opção não encontrada.");
  // Collect versioned rows so schema, items, templates and audit change atomically.
  const rows: { path: string; data: any; updateTime: string; values: Item["values"] }[] = [];
  for (const kind of ["items", "templates"]) {
    let token = "";
    do {
      const page = await db.versionedPage<any>(`boards/${board.id}/${kind}`, 100, token);
      for (const row of page.items) {
        const values = replaceOption(column, row.data.values ?? {}, option.name, "");
        if (values) rows.push({ path: `boards/${board.id}/${kind}/${row.data.id}`, ...row, values });
      }
      token = page.nextPageToken;
    } while (token);
  }
  const affectedItems = rows.filter(r => r.path.includes("/items/")).length;
  const affectedTemplates = rows.length - affectedItems;
  if (request.method === "GET") return Response.json({ affectedItems, affectedTemplates }, { headers: { "Cache-Control": "no-store" } });
  if (request.method !== "POST") throw new HttpError(405, "Método não permitido.");
  const input = z.object({ action: z.enum(["rename", "delete"]), name: z.string().trim().min(1).max(120).optional(), color: z.string().regex(/^#[\da-fA-F]{6}$/).optional(), confirmedItems: z.number().int().min(0), confirmedTemplates: z.number().int().min(0), expectedUpdatedAt: z.string() }).parse(await request.json());
  if (!version || version.data.updatedAt !== board.updatedAt || board.updatedAt !== input.expectedUpdatedAt || input.confirmedItems !== affectedItems || input.confirmedTemplates !== affectedTemplates) throw new HttpError(409, "Os dados mudaram; confira novamente os itens afetados.");
  const newName = input.action === "delete" ? "" : input.name ?? option.name;
  if (newName && column.options!.some(o => o.id !== option.id && o.name === newName)) throw new HttpError(400, "Já existe uma opção com esse nome.");
  const updatedColumn = { ...column, options: column.options!.flatMap(o => o.id === option.id ? newName ? [{ ...o, name: newName, color: input.color ?? o.color }] : [] : [o]) };
  const updated = { ...board, columns: board.columns.map(c => c.id === column.id ? updatedColumn : c), updatedAt: now() };
  // Keep mapped public choices consistent with the updated board.
  if (updated.publicForm) updated.publicForm = { ...updated.publicForm, fields: updated.publicForm.fields.map(f => f.target === column.id ? { ...f, options: updatedColumn.options.map(o => o.name) } : f) };
  const writes: { path: string; data: object; updateTime?: string; create?: boolean }[] = [{ path: `boards/${board.id}`, data: updated, updateTime: version.updateTime }];
  for (const row of rows) {
    const values = replaceOption(column, row.data.values, option.name, newName)!;
    writes.push({ path: row.path, data: { ...row.data, values, updatedAt: now() }, updateTime: row.updateTime });
    if (row.path.includes("/items/")) {
      const activityId = id();
      writes.push({ path: `boards/${board.id}/activities/${activityId}`, data: { id: activityId, boardId: board.id, itemId: row.data.id, author: actor.member.name, createdAt: now(), text: newName ? `${column.name}: ${option.name} → ${newName}` : `${column.name}: opção ${option.name} excluída; valor removido.` }, create: true });
    }
  }
  await db.commit(writes);
  return Response.json({ board: updated, affectedItems, affectedTemplates });
}
