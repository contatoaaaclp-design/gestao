import { type Actor } from "./auth";
import { DB } from "./db";
import { canAccess, canReviewProposal, type Board, type Notification, type Proposal } from "../shared/model";
import { proposalExpired } from "./proposal-notifications";

type InboxNotification = Notification & { proposalEvent?: string; proposalId?: string };

export async function readInbox(db: DB, actor: Actor, kind: "all" | "proposals" | "notifications" = "all") {
  const [pending, notices] = await Promise.all([
    db.query<Proposal>("proposals", [{ field: "state", value: "pending" }], 100),
    kind === "proposals" ? Promise.resolve([] as InboxNotification[]) : db.query<InboxNotification>("notifications", [{ field: "userId", value: actor.uid }], 100),
  ]);
  const live = pending.filter(p => !proposalExpired(p));
  const boardIds = [...new Set([
    ...(kind === "notifications" ? [] : live.map(p => p.boardId)),
    ...notices.map(n => n.boardId),
  ])];
  // Keep the REST call budget bounded even for a large, diverse inbox.
  const boards = boardIds.length > 20
    ? await db.list<Board>("boards", 1000)
    : (await Promise.all(boardIds.map(boardId => db.get<Board>(`boards/${boardId}`)))).filter((b): b is Board => !!b);
  const byId = new Map(boards.map(b => [b.id, b]));
  const pendingIds = new Set(live.map(p => p.id));
  return {
    proposals: kind === "notifications" ? [] : live.filter(p => {
      const board = byId.get(p.boardId);
      return board && canReviewProposal(board, actor.member, p.userId, p.department ?? String(p.payload?.department ?? ""));
    }),
    notifications: notices.filter(n => {
      const board = byId.get(n.boardId);
      return board && canAccess(board, actor.uid, actor.member.role, actor.member.teamIds)
        && (!["pending", "expiring"].includes(n.proposalEvent ?? "") || pendingIds.has(n.proposalId!));
    }).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 50),
  };
}
