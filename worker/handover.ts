import { z } from "zod";
import { DB, HttpError, digest, id, now } from "./db";
import { admin, type Actor } from "./auth";
import { type Board, type Item } from "../shared/model";
import { departments, departmentAccounts } from "../shared/marine";
import { startBackup } from "./backups";

export const handoverInput = z
  .object({
    year: z.number().int().min(2027).max(2100),
    newYear: z.number().int().min(2028).max(2101),
    outgoingIds: z.array(z.string().regex(/^[\w-]{1,180}$/)).max(20),
    copyOpen: z.boolean(),
    invitations: z
      .array(
        z.object({
          email: z.email(),
          name: z.string().trim().min(1).max(120),
          department: z.enum(departments),
          role: z.enum(["admin", "member"]),
        }),
      )
      .min(6)
      .max(20),
  })
  .refine((v) => v.newYear === v.year + 1, "O ano novo deve ser o seguinte.")
  .refine(
    (v) =>
      departments.every((d) =>
        v.invitations.some(
          (i) => i.department === d && (d !== "Mesa" || i.role === "admin"),
        ),
      ),
    "Inclua a mesa e as cinco diretorias.",
  );
type Plan = z.infer<typeof handoverInput> & {
  id: string;
  boardIds: string[];
  step: number;
  audit: { step: number; by: string; at: string }[];
  createdBy: string;
  createdAt: string;
  after: string;
  index: number;
  backupId?: string;
  leaseUntil?: string;
};
const planPath = (year: number) => `handovers/${year}`;

export async function beginHandover(db: DB, actor: Actor, body: unknown) {
  admin(actor);
  const input = handoverInput.parse(body);
  if (input.outgoingIds.includes(actor.uid))
    throw new HttpError(
      400,
      "Mantenha a conta que executa a passagem ativa até concluir.",
    );
  for (const invitation of input.invitations) {
    const fixed = departmentAccounts.find(
      (a) => a.email === invitation.email.toLowerCase(),
    );
    if (
      fixed &&
      (fixed.department !== invitation.department ||
        fixed.role !== invitation.role)
    )
      throw new HttpError(400, "Preserve os perfis das contas institucionais.");
  }
  const boards = await db.scan<Board>("boards", 1000);
  if (boards.length >= 1000)
    throw new HttpError(
      409,
      "Seleção de quadros requer revisão administrativa.",
    );
  const boardIds = boards
    .filter((b) => !b.archived && b.id.startsWith(`marine-${input.year}-`))
    .map((b) => b.id);
  if (!boardIds.length)
    throw new HttpError(400, "Nenhum quadro ativo encontrado para o ano.");
  const plan: Plan = {
    ...input,
    id: id(),
    boardIds,
    step: 0,
    audit: [],
    createdBy: actor.uid,
    createdAt: now(),
    after: "",
    index: 0,
  };
  const lock = await db.versioned<any>("scheduler/handover");
  if (lock?.data.active)
    throw new HttpError(409, "Conclua a passagem em andamento.");
  await db.commit([
    { path: planPath(input.year), data: plan, create: true },
    {
      path: "scheduler/handover",
      data: { active: true, year: input.year },
      ...(lock ? { updateTime: lock.updateTime } : { create: true }),
    },
  ]);
  return plan;
}

export async function executeHandover(db: DB, actor: Actor, year: number) {
  admin(actor);
  const path = planPath(year),
    prior = await db.versioned<Plan>(path);
  if (!prior) throw new HttpError(404, "Passagem não encontrada.");
  const plan = prior.data;
  if (plan.step === 6) {
    await db.set("scheduler/handover", { active: false, year });
    return plan;
  }
  if (plan.leaseUntil && plan.leaseUntil > now())
    throw new HttpError(409, "Uma etapa já está em execução.");
  plan.leaseUntil = new Date(Date.now() + 120000).toISOString();
  await db.commit([{ path, data: plan, updateTime: prior.updateTime }]);
  try {
    let done = false;
    if (plan.step === 0) {
      if (!plan.backupId) plan.backupId = (await startBackup(db, actor.uid)).id;
      done = !!(await db.get(`backups/${plan.backupId}`));
    }
    if (plan.step === 1) {
      const tokens = await db.scan<any>("connectorTokens", 10, plan.after);
      for (const token of tokens)
        await db.set(`connectorTokens/${token.id}`, {
          ...token,
          revoked: true,
          revokedBy: actor.uid,
          revokedAt: now(),
        });
      plan.after = tokens.at(-1)?.id ?? plan.after;
      done = tokens.length < 10;
    }
    if (plan.step === 2) {
      const batch = plan.outgoingIds.slice(plan.index, plan.index + 10);
      for (const uid of batch) {
        if (uid === actor.uid)
          throw new HttpError(
            400,
            "Esta conta deve permanecer ativa para concluir a passagem.",
          );
        const member = await db.get<any>(`members/${uid}`);
        if (member)
          await db.set(`members/${uid}`, {
            ...member,
            active: false,
            suspendedBy: actor.uid,
            suspendedAt: now(),
          });
      }
      plan.index += batch.length;
      done = plan.index >= plan.outgoingIds.length;
    }
    if (plan.step === 3) {
      const batch = plan.invitations.slice(plan.index, plan.index + 5);
      for (const invitation of batch) {
        const email = invitation.email.toLowerCase();
        await db.set(`invitations/${await digest(email)}`, {
          ...invitation,
          email,
          teamIds:
            invitation.department === "Mesa"
              ? ["mesa"]
              : ["dir-" + invitation.department.toLowerCase()],
          used: false,
          createdAt: now(),
          expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
          handoverId: plan.id,
        });
      }
      plan.index += batch.length;
      done = plan.index >= plan.invitations.length;
    }
    if (plan.step === 4) {
      const batch = plan.boardIds.slice(plan.index, plan.index + 5);
      for (const boardId of batch) {
        const board = await db.get<Board>(`boards/${boardId}`);
        if (board)
          await db.set(`boards/${boardId}`, {
            ...board,
            archived: true,
            readOnly: true,
            formEnabled: false,
            updatedAt: now(),
          });
      }
      plan.index += batch.length;
      done = plan.index >= plan.boardIds.length;
    }
    if (plan.step === 5) {
      const sourceId = plan.boardIds[plan.index];
      if (!sourceId) done = true;
      else {
        const board = await db.get<Board>(`boards/${sourceId}`);
        if (!board)
          throw new HttpError(409, "Quadro de origem não encontrado.");
        const targetId = sourceId.replace(
          `marine-${plan.year}-`,
          `marine-${plan.newYear}-`,
        );
        if (!plan.after) {
          const target = await db.get<any>(`boards/${targetId}`);
          if (target && target.handoverId !== plan.id)
            throw new HttpError(409, "Já existe um quadro no ano de destino.");
          if (!target) {
            const { formKey, ...structure } = board;
            await db.set(`boards/${targetId}`, {
              ...structure,
              id: targetId,
              name: board.name.replaceAll(
                String(plan.year),
                String(plan.newYear),
              ),
              workspace: board.workspace.replaceAll(
                String(plan.year),
                String(plan.newYear),
              ),
              columns: board.columns.map((column) => ({
                ...column,
                ...(column.targetBoardId
                  ? {
                      targetBoardId: plan.boardIds.includes(
                        column.targetBoardId,
                      )
                        ? column.targetBoardId.replace(
                            `marine-${plan.year}-`,
                            `marine-${plan.newYear}-`,
                          )
                        : column.targetBoardId,
                    }
                  : {}),
              })),
              archived: false,
              readOnly: false,
              formEnabled: false,
              eventStart: "",
              eventEnd: "",
              createdAt: now(),
              updatedAt: now(),
              handoverId: plan.id,
            });
          }
        }
        if (plan.copyOpen) {
          const items = await db.scan<Item>(
            `boards/${sourceId}/items`,
            10,
            plan.after,
          );
          for (const item of items)
            if (!item.deleted && !item.archived && item.status !== "Feito" && !item.managedRecord) {
              const targetPath = `boards/${targetId}/items/${item.id}`;
              if (!(await db.get(targetPath)))
                await db.set(targetPath, {
                  ...item,
                  boardId: targetId,
                  owner: plan.outgoingIds.includes(item.owner)
                    ? ""
                    : item.owner,
                  dependencies: [],
                  parentId: "",
                  sourceBoardId: sourceId,
                  sourceItemId: item.id,
                  values: Object.fromEntries(
                    Object.entries(item.values).filter(
                      ([key]) =>
                        !board.columns.some(
                          (c) =>
                            c.id === key &&
                            ["relation", "mirror"].includes(c.type),
                        ),
                    ),
                  ),
                  createdAt: now(),
                  updatedAt: now(),
                });
            }
          plan.after = items.at(-1)?.id ?? plan.after;
          if (items.length < 10) {
            plan.index++;
            plan.after = "";
          }
        } else plan.index++;
        done = plan.index >= plan.boardIds.length;
      }
    }
    if (done) {
      plan.audit.push({ step: plan.step, by: actor.uid, at: now() });
      plan.step++;
      plan.after = "";
      plan.index = 0;
    }
    plan.leaseUntil = "";
    await db.set(path, plan);
    if (plan.step === 6)
      await db.set("scheduler/handover", { active: false, year });
    return plan;
  } catch (error) {
    // Replays are safe: deterministic paths and no overwrite of cloned items.
    await db.set(path, { ...prior.data, leaseUntil: "" });
    throw error;
  }
}

export async function handoverRoute(
  request: Request,
  db: DB,
  actor: Actor,
  path: string,
) {
  const match = path.match(/^\/handover(?:\/(\d{4})(\/execute)?)?$/);
  if (!match) return null;
  admin(actor);
  if (actor.member.department && actor.member.department !== "Mesa")
    throw new HttpError(403, "Passagem exclusiva da mesa.");
  let result: unknown;
  if (request.method === "POST" && !match[1])
    result = await beginHandover(db, actor, await request.json());
  else if (request.method === "POST" && match[2])
    result = await executeHandover(db, actor, Number(match[1]));
  else if (request.method === "GET" && match[1])
    result = await db.get(planPath(Number(match[1])));
  else throw new HttpError(405, "Método não permitido.");
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
