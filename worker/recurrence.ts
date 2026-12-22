import { validateColumnValues } from "../shared/columns";
import { z } from "zod";
import { itemSnapshot } from "../shared/weekly";
import { DB, HttpError, digest, now } from "./db";
import { boardAccess, boardWrite, type Actor } from "./auth";
import {
  type Board,
  type Member,
  canAccess,
  canEditBoard,
  localDate,
  newItem,
} from "../shared/model";
import { type ItemTemplate } from "../shared/marine";
import { nextOccurrence } from "../shared/recurrence";
export async function recurrenceRoute(
  request: Request,
  db: DB,
  actor: Actor,
  path: string,
) {
  const match = path.match(
    /^\/marine\/boards\/([\w-]+)\/templates\/([\w-]+)\/recurrence$/,
  );
  if (!match) return null;
  if (request.method !== "PUT")
    throw new HttpError(405, "Método não permitido.");
  const board = await boardAccess(db, actor, match[1]);
  boardWrite(actor, board);
  const input = z
    .object({
      enabled: z.boolean(),
      frequency: z.enum(["weekly", "fortnightly", "monthly"]),
      start: z.iso.date(),
      owner: z.string().regex(/^[\w-]{0,180}$/),
    })
    .parse(await request.json());
  if (input.owner) {
    const owner = await db.get<Member>(`members/${input.owner}`);
    if (
      !owner?.active ||
      !canAccess(board, owner.id, owner.role, owner.teamIds)
    )
      throw new HttpError(400, "Responsável sem acesso ao quadro.");
  }
  const target = `boards/${board.id}/templates/${match[2]}`,
    prior = await db.versioned<ItemTemplate>(target);
  if (!prior) throw new HttpError(404, "Modelo não encontrado.");
  const result = {
    ...prior.data,
    recurrence: {
      ...input,
      next: input.start,
      createdBy: actor.uid,
      updatedAt: now(),
    },
  };
  await db.commit([
    { path: target, data: result, updateTime: prior.updateTime },
  ]);
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
export async function generateOccurrence(
  db: DB,
  board: Board,
  templateId: string,
) {
  if (board.archived || board.readOnly) return;
  const path = `boards/${board.id}/templates/${templateId}`,
    prior = await db.versioned<ItemTemplate>(path);
  const template = prior?.data,
    recurrence = template?.recurrence;
  if (
    !prior ||
    !template ||
    !recurrence?.enabled ||
    recurrence.next > localDate()
  )
    return;
  const creator = await db.get<Member>(`members/${recurrence.createdBy}`);
  if (!creator || !canEditBoard(board, creator)) return;
  if (recurrence.owner) {
    const owner = await db.get<Member>(`members/${recurrence.owner}`);
    if (
      !owner?.active ||
      !canAccess(board, owner.id, owner.role, owner.teamIds)
    )
      return;
  }
  const itemId =
    "repeat-" + (await digest(`${board.id}/${templateId}/${recurrence.next}`));
  const itemPath = `boards/${board.id}/items/${itemId}`,
    existing = await db.get(itemPath);
  const eventId = "recurring-" + itemId;
  const item = {
    ...newItem(board.id, template.name, board.groups[0]),
    id: itemId,
    description: template.description,
    priority: template.priority,
    department: template.department,
    values: template.values,
    owner: recurrence.owner,
    due: recurrence.next,
    recurrenceTemplateId: templateId,
  };
  validateColumnValues(board, item.values);
  const boardVersion = await db.versioned<Board>(`boards/${board.id}`);
  if (boardVersion && boardVersion.data.updatedAt !== board.updatedAt) return;
  // Item, automation trigger, audit and next date advance atomically.
  await db.commit([
    ...(boardVersion ? [{ path: `boards/${board.id}`, data: boardVersion.data, updateTime: boardVersion.updateTime }] : []),
    {
      path,
      data: {
        ...template,
        recurrence: {
          ...recurrence,
          next: nextOccurrence(
            recurrence.next,
            recurrence.frequency,
            recurrence.start,
          ),
        },
      },
      updateTime: prior.updateTime,
    },
    ...(!existing
      ? [
          { path: itemPath, data: item, create: true },
          {
            path: `boards/${board.id}/activities/${eventId}`,
            data: {
              id: eventId,
              boardId: board.id,
              itemId,
              changeKind:"created",
              after:itemSnapshot(item),
              text: "Demanda recorrente gerada a partir de modelo.",
              author: "Farol",
              createdAt: now(),
            },
            create: true,
          },
          {
            path: `automationEvents/${eventId}`,
            data: {
              id: eventId,
              boardId: board.id,
              item,
              previous: null,
              attempts: 0,
              createdAt: now(),
            },
            create: true,
          },
        ]
      : []),
  ]);
}
export async function scanRecurrences(db: DB) {
  const cursor = (await db.get<any>("scheduler/recurrences")) ?? {
    boardAfter: "",
    boardId: "",
    after: "",
  };
  const board = cursor.boardId
    ? await db.get<Board>(`boards/${cursor.boardId}`)
    : (await db.scan<Board>("boards", 1, cursor.boardAfter))[0];
  if (!board) {
    await db.set("scheduler/recurrences", {
      boardAfter: "",
      boardId: "",
      after: "",
    });
    return;
  }
  const templates =
    board.archived || board.readOnly
      ? []
      : await db.scan<ItemTemplate>(
          `boards/${board.id}/templates`,
          3,
          cursor.after,
        );
  for (const template of templates) {
    try {
      await generateOccurrence(db, board, template.id);
    } catch (error) {
      if (!(error instanceof HttpError) || error.status !== 409) throw error;
    }
  }
  await db.set(
    "scheduler/recurrences",
    templates.length === 3
      ? {
          boardId: board.id,
          boardAfter: cursor.boardAfter,
          after: templates.at(-1)!.id,
        }
      : { boardId: "", boardAfter: board.id, after: "" },
  );
}
