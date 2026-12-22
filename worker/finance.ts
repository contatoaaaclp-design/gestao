import { DB, HttpError, now } from "./db";
import { admin, boardAccess, boardWrite, type Actor } from "./auth";
import { financeInput } from "../shared/finance";
export async function financeRoute(
  request: Request,
  db: DB,
  actor: Actor,
  path: string,
) {
  const match = path.match(/^\/boards\/([\w-]+)\/finance(?:\/([\w-]+))?$/);
  if (!match) return null;
  admin(actor);
  const board = await boardAccess(db, actor, match[1]);
  if (board.accessPolicy !== "mesa" || !board.id.endsWith("-financeiro"))
    throw new HttpError(403, "Use o quadro Financeiro da mesa.");
  const collection = `boards/${board.id}/finance`;
  if (request.method === "GET" && !match[2]) {
    const after = new URL(request.url).searchParams.get("after") ?? "";
    if (after && !/^[\w-]{1,180}$/.test(after))
      throw new HttpError(400, "Cursor inválido.");
    const items = await db.scan<any>(collection, 100, after);
    return Response.json(
      { items: items.filter(entry => !entry.deleted), next: items.length === 100 ? items.at(-1)!.id : "" },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  if (request.method === "PUT" && match[2]) {
    boardWrite(actor, board);
    const input = financeInput.parse(await request.json());
    const entry = {
      ...input,
      id: match[2],
      boardId: board.id,
      createdBy: actor.uid,
      createdAt: now(),
    };
    await db.commit([
      { path: `${collection}/${match[2]}`, data: entry, create: true },
    ]);
    return Response.json(entry, { status: 201 });
  }
  throw new HttpError(405, "Método não permitido.");
}
