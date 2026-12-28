import { z } from "zod";
import { isDepartmentTransfer } from "../shared/department-transfer";
import { type Item, type Proposal } from "../shared/model";
import { boardAccess, interactive, itemWrite, type Actor } from "./auth";
import { DB, HttpError, id, now } from "./db";
import { proposalNoticeWrites } from "./proposal-notifications";

export async function proposeTransfer(db: DB, actor: Actor, boardId: string, itemId: string, raw: unknown) {
  interactive(actor);
  const payload = z.object({ department: z.string(), sourceUpdatedAt: z.string() }).strict().parse(raw);
  const board = await boardAccess(db, actor, boardId);
  const original = await db.get<Item>(`boards/${boardId}/items/${itemId}`);
  if (!original || original.deleted || original.archived || original.managedRecord) throw new HttpError(404, "Demanda indisponível.");
  itemWrite(actor, board, original);
  const change = { department: payload.department };
  if (!isDepartmentTransfer(board, "update", change, original) || (actor.member.role !== "admin" && original.department !== actor.member.department))
    throw new HttpError(403, "Proponha a transferência de uma demanda da sua diretoria para outra diretoria.");
  if (original.updatedAt !== payload.sourceUpdatedAt) throw new HttpError(409, "A demanda mudou. Reabra os detalhes antes de propor a transferência.");
  const proposal: Proposal = {
    id: id(), userId: actor.uid, source: "farol", boardId, itemId,
    action: "update", payload: change, department: payload.department,
    before: { department: original.department }, after: change,
    sourceUpdatedAt: original.updatedAt, boardName: board.name, itemName: original.name,
    state: "pending", createdAt: now(), updatedAt: now(), idempotencyKey: id(),
    credentialName: "Transferência pelo Farol",
  };
  await db.commit([{ path: `proposals/${proposal.id}`, data: proposal, create: true }, ...await proposalNoticeWrites(db, board, proposal)]);
  return proposal;
}
