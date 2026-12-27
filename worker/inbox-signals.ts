import { DB, id } from "./db";
import { canReviewProposal, type Board, type Member } from "../shared/model";

// This marker contains no inbox content and is committed with the real change.
export const inboxSignal = (userId: string) => ({
  path: `inboxSignals/${userId}`, data: { revision: id() },
});

export async function proposalSignals(db: DB, board: Board, proposerId: string, department = "") {
  const members = await db.list<Member>("members", 100);
  return members.filter(member => canReviewProposal(board, member, proposerId, department)).map(member => inboxSignal(member.id));
}
