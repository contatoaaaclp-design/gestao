import type { Proposal } from "./model";

export function connectorLinks(origin: string, boardId: string, itemId = "", group = "", proposalId = "") {
  const board = new URL("/app", origin || "https://relative.invalid");
  board.searchParams.set("board", boardId);
  const item = new URL(board), groupLink = new URL(board), proposal = new URL(board);
  if (itemId) item.searchParams.set("item", itemId);
  if (group) groupLink.searchParams.set("group", group);
  if (proposalId) proposal.searchParams.set("proposal", proposalId);
  const href = (url: URL) => origin ? url.href : url.pathname + url.search;
  return { boardUrl: href(board), itemUrl: itemId ? href(item) : null,
    groupUrl: group ? href(groupLink) : null, proposalUrl: proposalId ? href(proposal) : null };
}

export function proposalResult(p: Proposal, origin: string, time = Date.now()) {
  const expiresAt = new Date(Date.parse(p.createdAt) + 7 * 86400000).toISOString();
  const state = p.state === "pending" && Date.parse(expiresAt) <= time ? "expired" : p.state;
  return { state, proposalId: p.id, boardId: p.boardId, itemId: p.action === "rename_group" ? null : p.itemId,
    itemExists: state === "approved" && p.action !== "rename_group", idempotencyKey: p.idempotencyKey,
    expiresAt, ageSeconds: Math.max(0, Math.floor((time - Date.parse(p.createdAt)) / 1000)),
    updatedAt: p.updatedAt ?? p.reviewedAt ?? p.createdAt,
    origin: { type: p.source === "interactive" ? "interactive" : "connector", name: p.credentialName ?? "Muse" },
    ...connectorLinks(origin, p.boardId, p.action === "rename_group" ? "" : p.itemId,
      String(p.payload.group ?? ""), p.id) };
}
