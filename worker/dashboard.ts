import { dashboardSchema, type Widget } from "../shared/dashboard";
import { canAccess, type Board } from "../shared/model";
import { interactive, type Actor } from "./auth";
import { DB, HttpError, now } from "./db";

export async function dashboardRoute(request: Request, db: DB, actor: Actor, path: string) {
  if (path !== "/dashboard") return null;
  interactive(actor);
  const preferencePath = `dashboardPreferences/${actor.uid}`;
  const boards = new Map((await db.list<Board>("boards", 1000)).filter(b => !b.archived && canAccess(b, actor.uid, actor.member.role, actor.member.teamIds)).map(b => [b.id,b]));
  const allowed = (widget: Widget) => boards.has(widget.boardId) && (widget.kind !== "balance" || (actor.member.role === "admin" && boards.get(widget.boardId)?.accessPolicy === "mesa" && widget.boardId.endsWith("-financeiro")));
  if (request.method === "GET") {
    const stored = await db.get<{ widgets: Widget[] }>(preferencePath);
    return Response.json({ widgets: (stored?.widgets ?? []).filter(allowed) }, { headers: { "Cache-Control": "no-store" } });
  }
  if (request.method === "PUT") {
    const input = dashboardSchema.parse(await request.json());
    if (!input.widgets.every(allowed)) throw new HttpError(403, "Selecione apenas quadros e indicadores autorizados.");
    await db.set(preferencePath, { ...input, id: actor.uid, updatedAt: now() });
    return Response.json(input, { headers: { "Cache-Control": "no-store" } });
  }
  throw new HttpError(405, "Método não permitido.");
}
