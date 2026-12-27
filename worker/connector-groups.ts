type ProposalWrite = { path: string; data: object; create?: boolean; updateTime?: string };
import { z } from "zod";
import { DB, HttpError, id, now } from "./db";
import { boardAccess, boardWrite, operational, type Actor } from "./auth";
import type { Board } from "../shared/model";

export const renameGroupInput = z.object({ group: z.string().min(1).max(120), newName: z.string().trim().min(1).max(120) }).strict();
export function validateGroupRename(board: Board, input: z.infer<typeof renameGroupInput>) {
  if (!board.groups.includes(input.group)) throw new HttpError(404, "Grupo não encontrado neste quadro.");
  if (input.group === input.newName || board.groups.includes(input.newName)) throw new HttpError(400, "Escolha um nome diferente e ainda não utilizado.");
}
export async function renameConnectorGroup(db: DB, actor: Actor, boardId: string, body: unknown, proposalId?: string, proposalWrites: ProposalWrite[] = []) {
  operational(actor);
  const board = await boardAccess(db, actor, boardId); boardWrite(actor, board);
  const input = renameGroupInput.parse(body);
  const activityId = proposalId ? `group-${proposalId}` : id();
  if (proposalId && await db.get(`boards/${boardId}/activities/${activityId}`)) {
    if (proposalWrites.length) await db.commit(proposalWrites);
    return board;
  }
  const version = await db.versioned<Board>(`boards/${boardId}`);
  if (!version) throw new HttpError(404, "Quadro não encontrado.");
  if (version.data.updatedAt !== board.updatedAt) throw new HttpError(409, "O quadro mudou. Confira o grupo novamente.");
  boardWrite(actor, version.data);
  validateGroupRename(version.data, input);
  const items = await db.queryVersions<any>(`boards/${boardId}/items`, [{ field: "group", value: input.group }], 201);
  const templates = await db.queryVersions<any>(`boards/${boardId}/templates`, [{ field: "group", value: input.group }], 101);
  if (items.length > 200 || templates.length > 100) throw new HttpError(422, "Renomeação aceita até 200 itens e 100 modelos no grupo. Nenhuma alteração foi aplicada.");
  const updated = { ...version.data, groups: version.data.groups.map(g => g === input.group ? input.newName : g), updatedAt: now() };
  if (updated.publicForm?.group === input.group) updated.publicForm = { ...updated.publicForm, group: input.newName };
  const writes = [
    ...proposalWrites,
    { path: `boards/${boardId}`, data: updated, updateTime: version.updateTime },
    ...items.map(row => ({ path: `boards/${boardId}/items/${row.data.id}`, data: { ...row.data, group: input.newName, updatedAt: now() }, updateTime: row.updateTime })),
    ...templates.map(row => ({ path: `boards/${boardId}/templates/${row.data.id}`, data: { ...row.data, group: input.newName, updatedAt: now() }, updateTime: row.updateTime })),
    { path: `boards/${boardId}/activities/${activityId}`, data: { id: activityId, boardId, itemId: "", text: `Grupo renomeado: ${input.group} → ${input.newName}`, author: actor.member.name, tokenId: actor.tokenId ?? "", proposalId: proposalId ?? "", createdAt: now() }, create: true },
  ];
  await db.commit(writes);
  return updated;
}
