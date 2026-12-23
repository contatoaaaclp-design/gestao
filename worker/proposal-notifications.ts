import { emailEvent, emailOutbox } from "./email";
import { DB, now } from "./db";
import { inboxSignal } from "./inbox-signals";
import {
  canReviewProposal,
  type Board,
  type Member,
  type Proposal,
} from "../shared/model";
export const proposalExpired = (p: Pick<Proposal, "state" | "createdAt">) =>
  p.state === "pending" && Date.now() - Date.parse(p.createdAt) >= 7 * 86400000;
export async function proposalNoticeWrites(
  db: DB,
  board: Board,
  p: Pick<Proposal, "id" | "userId"> & Partial<Pick<Proposal,"itemId"|"itemName">>,
  expired = false,
) {
  const members = await db.list<Member>("members", 100);
  return members
    .filter((member) => canReviewProposal(board, member, p.userId))
    .flatMap((member) => {
      const id = `proposal-${p.id}-${expired ? "expired-" : ""}${member.id}`;
      return [{
        path: `notifications/${id}`,
        data: {
          id,
          userId: member.id,
          boardId: board.id,
          proposalId: p.id,
          proposalEvent: expired ? "expired" : "pending",
          text: expired
            ? "Proposta Muse expirada após sete dias."
            : "Nova proposta Muse aguardando sua confirmação.",
          read: false,
          createdAt: now(),
          pushState: "pending",
        },
      }, inboxSignal(member.id), ...(!expired && (board.accessPolicy === "department" ? member.department === board.department : member.role === "admin") ? emailOutbox({...emailEvent(id, "proposal", board, {id:p.itemId, name:p.itemName || board.name})!, proposalId:p.id}) : [])];
    });
}
export async function expireProposal(db: DB, p: Proposal) {
  const prior = await db.versioned<Proposal>(`proposals/${p.id}`);
  if (!prior || !proposalExpired(prior.data)) return false;
  const board = await db.get<Board>(`boards/${p.boardId}`);
  const activityId = "proposal-expired-" + p.id;
  await db.commit([
    {
      path: `proposals/${p.id}`,
      data: { ...prior.data, state: "expired", expiredAt: now() },
      updateTime: prior.updateTime,
    },
    {
      path: `boards/${p.boardId}/activities/${activityId}`,
      data: {
        id: activityId,
        boardId: p.boardId,
        itemId: p.itemId,
        text: "Proposta Muse expirada após sete dias.",
        author: "Farol",
        createdAt: now(),
      },
    },
    ...(board ? await proposalNoticeWrites(db, board, p, true) : []),
  ]);
  return true;
}
export async function scanProposalExpiry(db: DB) {
  const cursor = await db.get<any>("scheduler/proposals");
  const rows = await db.scan<Proposal>("proposals", 4, cursor?.after ?? "");
  for (const p of rows) if (proposalExpired(p)) await expireProposal(db, p);
  await db.set("scheduler/proposals", {
    after: rows.length === 4 ? rows.at(-1)!.id : "",
  });
}
