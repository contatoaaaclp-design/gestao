import { boardAccess, type Actor } from "./auth";
import { DB, HttpError } from "./db";
import type { Item } from "../shared/model";
const json = (value: unknown) =>
  Response.json(value, {
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });

// Bounded reads: access is checked again on every page, including shared links.
export async function boardReadRoute(
  request: Request,
  db: DB,
  actor: Actor,
  path: string,
) {
  const match = path.match(
    /^\/boards\/([\w-]+)\/items(?:\/([\w-]+)(?:\/(comments|activities|attachments))?)?$/,
  );
  if (!match || request.method !== "GET") return null;
  const [, boardId, itemId, kind] = match;
  await boardAccess(db, actor, boardId);
  const url = new URL(request.url);
  if (!itemId) {
    return json(
      await db.page<Item>(
        `boards/${boardId}/items`,
        100,
        url.searchParams.get("pageToken") ?? "",
      ),
    );
  }
  const item = await db.get<Item>(`boards/${boardId}/items/${itemId}`);
  if (!item) throw new HttpError(404, "Item não encontrado.");
  // A direct link to a trashed item returns it (deleted: true) so the screen
  // can offer restore instead of an indistinguishable not-found error.
  // History subresources of a trashed item stay unavailable.
  if (item.deleted && kind)
    throw new HttpError(404, "Item na lixeira.");
  if (!kind) return json(item);
  return json(
    await db.queryPage(
      `boards/${boardId}/${kind}`,
      [{ field: "itemId", value: itemId }],
      30,
      url.searchParams.get("cursor") ?? "",
    ),
  );
}
