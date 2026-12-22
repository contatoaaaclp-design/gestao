export type ItemLink = { boardId: string; itemId: string };
export function readItemLink(search: string): ItemLink | null {
  const params = new URLSearchParams(search),
    boardId = params.get("board") ?? "",
    itemId = params.get("item") ?? "";
  return /^[\w-]{1,180}$/.test(boardId) &&
    (!itemId || /^[\w-]{1,180}$/.test(itemId))
    ? { boardId, itemId }
    : null;
}
export function itemLink(pathname: string, boardId: string, itemId = "") {
  const params = new URLSearchParams({ board: boardId });
  if (itemId) params.set("item", itemId);
  return `${pathname}?${params}`;
}
