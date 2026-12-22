import { validateColumnValues } from "../shared/columns";
import { z } from "zod";
import { DB, HttpError, now } from "./db";
import { type Actor, admin, boardAccess, boardWrite, itemWrite } from "./auth";
import {
  type Board,
  type Item,
  type Member,
  canAccess,
  localDate,
  newItem,
  visibleItems,
} from "../shared/model";
import {
  departments,
  marine,
  departmentAccounts,
  needsAttention,
  type ItemTemplate,
} from "../shared/marine";
import { saveItem } from "./operations";
import { itemSnapshot } from "../shared/weekly";
const json = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8",
    },
  });
const uuid = z.string().regex(/^[\w-]{1,180}$/);

export async function recordMeetingAction(
  db: DB,
  actor: Actor,
  board: Board,
  meetingId: string,
  actionId: string,
  body: unknown,
) {
  admin(actor);
  boardWrite(actor,board);
  const input = z
    .object({
      name: z.string().trim().min(1).max(240),
      targetBoardId: uuid,
      department: z.enum(departments),
      owner: z.string().max(180).default(""),
      due: z.union([z.literal(""), z.iso.date()]).default(""),
      agendaReviewed: z.literal(true),
    })
    .strict()
    .parse(body);
  if (board.id !== "marine-2027-atas")
    throw new HttpError(400, "Use o quadro ATAS E REUNIÕES.");
  const meeting = await db.get<Item>(`boards/${board.id}/items/${meetingId}`);
  if (!meeting || meeting.deleted || meeting.archived || meeting.parentId)
    throw new HttpError(404, "Reunião não encontrada.");
  let drive: URL;
  try {
    drive = new URL(String(meeting.values.link ?? ""));
    if (
      drive.protocol !== "https:" ||
      !["drive.google.com", "docs.google.com"].includes(drive.hostname)
    )
      throw Error();
  } catch {
    throw new HttpError(
      400,
      "Salve o link da ata no Google Drive antes de registrar encaminhamentos.",
    );
  }
  const target = await boardAccess(db, actor, input.targetBoardId);
  boardWrite(actor,target);
  if (
    target.accessPolicy !== "department" ||
    target.id === board.id ||
    target.department !== input.department
  )
    throw new HttpError(
      400,
      "Escolha somente o quadro da diretoria responsável.",
    );
  if (input.owner) {
    const owner = await db.get<Member>(`members/${input.owner}`);
    if (
      !owner?.active ||
      !canAccess(target, owner.id, owner.role, owner.teamIds) ||
      (owner.role !== "admin" && owner.department !== input.department)
    )
      throw new HttpError(400, "Responsável sem acesso ou de outra diretoria.");
  }
  const key = `ata-${meetingId}-${actionId}`;
  const existing = await db.get<Item>(`boards/${target.id}/items/${key}`);
  if (existing) return { item: existing, alreadyCreated: true };
  const linked: Item = {
    ...newItem(target.id, input.name, target.groups[0]),
    id: key,
    department: input.department,
    owner: input.owner,
    due: input.due,
    sourceMeetingId: meetingId,
    sourceBoardId: board.id,
    sourceActionId: actionId,
    values: {
      link: drive.href,
      notes: input.due
        ? "Encaminhamento da ata. Agenda conferida."
        : "Encaminhamento da ata. Prazo a confirmar; sem evento criado.",
    },
  };
  const subtask: Item = {
    ...linked,
    boardId: board.id,
    group: meeting.group,
    parentId: meetingId,
    sourceBoardId: target.id,
  };
  await db.commit([
    {path:`boards/${target.id}/activities/${key}`,data:{id:key,boardId:target.id,itemId:key,changeKind:"created",after:itemSnapshot(linked),text:"Encaminhamento de ata criado após conferência da Agenda",author:actor.member.name,createdAt:now()},create:true},
    { path: `boards/${target.id}/items/${key}`, data: linked, create: true },
    { path: `boards/${board.id}/items/${key}`, data: subtask, create: true },
    {
      path: `meetingActions/${key}`,
      data: {
        id: key,
        meetingId,
        boardId: board.id,
        targetBoardId: target.id,
        agendaReviewed: true,
        createdBy: actor.uid,
        createdAt: now(),
      },
      create: true,
    },
  ]);
  return { item: linked, alreadyCreated: false };
}

export async function marineRoute(
  request: Request,
  db: DB,
  actor: Actor,
  path: string,
): Promise<Response | null> {
  const method = request.method;
  if (path === "/marine/import-report" && method === "GET") {
    admin(actor);
    return json(await db.get("migrationReports/marine-2027"));
  }
  if (path === "/marine/import-sources" && method === "GET") {
    admin(actor);
    return json(
      await db.page(
        "migrationSources",
        100,
        new URL(request.url).searchParams.get("pageToken") ?? "",
      ),
    );
  }
  if (path === "/marine/config" && method === "GET")
    return json({
      ...marine,
      departments,
      accounts: departmentAccounts,
      stoppedDays: 7,
    });
  if (path === "/marine/dashboard" && method === "GET") {
    const boards = (await db.list<Board>("boards", 1000)).filter(
      (b) =>
        !b.archived &&
        canAccess(b, actor.uid, actor.member.role, actor.member.teamIds),
    );
    const items: Item[] = [];
    let truncated = false;
    for (const board of boards) {
      const batch = await db.list<Item>(`boards/${board.id}/items`, 1000);
      truncated ||= batch.length === 1000;
      items.push(...visibleItems(batch));
    }
    const today = localDate();
    return json({
      today,
      timezone: marine.timezone,
      boards,
      items,
      attention:
        actor.member.role === "admin"
          ? items.filter((i) => needsAttention(i, today))
          : [],
      meetings: items.filter((i) => i.meetingDate === today && !i.parentId),
      truncated,
      stoppedDays: 7,
      updatedAt: now(),
    });
  }
  if (path === "/marine/quotas") {
    admin(actor);
    if (method === "GET")
      return json({
        snapshots: await db.list("quotaSnapshots", 20),
        mode: "manual",
        notice:
          "Uso total consultado nos consoles dos provedores. Sem leitura automática de cotas ou ativação de faturamento.",
        links: {
          firebase: `https://console.firebase.google.com/project/${db.env.FIREBASE_PROJECT_ID}/firestore/usage`,
          cloudflare: "https://dash.cloudflare.com/",
          supabase: "https://supabase.com/dashboard",
        },
      });
    if (method === "POST") {
      const input = z
        .object({
          provider: z.enum(["Firebase", "Cloudflare", "Supabase"]),
          metric: z.string().min(1).max(80),
          used: z.number().finite().min(0),
          limit: z.number().finite().positive(),
          unit: z.string().min(1).max(40),
          period: z.string().min(1).max(80),
        })
        .strict()
        .parse(await request.json());
      const id =
        input.provider + "-" + input.metric.replace(/[^a-zA-Z0-9]/g, "-");
      const result = {
        ...input,
        id,
        checkedAt: now(),
        source: "console informado pela mesa",
        alert: input.used / input.limit >= 0.8,
      };
      await db.set(`quotaSnapshots/${id}`, result);
      return json(result);
    }
  }
  const action = path.match(
    /^\/marine\/boards\/([\w-]+)\/meetings\/([\w-]+)\/actions\/([\w-]+)$/,
  );
  if (action && method === "POST")
    return json(
      await recordMeetingAction(
        db,
        actor,
        await boardAccess(db, actor, action[1]),
        action[2],
        action[3],
        await request.json(),
      ),
      201,
    );
  const templates = path.match(
    /^\/marine\/boards\/([\w-]+)\/templates(?:\/([\w-]+))?(\/apply)?$/,
  );
  if (templates) {
    const board = await boardAccess(db, actor, templates[1]);
    if (method === "GET" && !templates[2])
      return json(
        await db.list<ItemTemplate>(`boards/${board.id}/templates`, 100),
      );
    if (method === "PUT" && templates[2] && !templates[3]) {
      boardWrite(actor, board);
      const input = z
        .object({ itemId: uuid, name: z.string().min(1).max(120) })
        .strict()
        .parse(await request.json());
      const item = await db.get<Item>(
        `boards/${board.id}/items/${input.itemId}`,
      );
      if (!item || item.deleted || item.archived)
        throw new HttpError(404, "Item não encontrado.");
      try { validateColumnValues(board, item.values); } catch (e) { throw new HttpError(400, (e as Error).message); }
      const template: ItemTemplate = {
        id: templates[2],
        boardId: board.id,
        name: input.name,
        department: item.department ?? board.department ?? "",
        description: item.description,
        priority: item.priority,
        values: item.values,
        updatedAt: now(),
      };
      const boardVersion = await db.versioned<Board>(`boards/${board.id}`);
      if (boardVersion && boardVersion.data.updatedAt !== board.updatedAt) throw new HttpError(409, "As colunas mudaram; reabra o quadro.");
      await db.commit([
        ...(boardVersion ? [{ path: `boards/${board.id}`, data: boardVersion.data, updateTime: boardVersion.updateTime }] : []),
        { path: `boards/${board.id}/templates/${template.id}`, data: template },
      ]);
      return json(template, 201);
    }
    if (method === "POST" && templates[2] && templates[3]) {
      const template = await db.get<ItemTemplate>(
        `boards/${board.id}/templates/${templates[2]}`,
      );
      if (!template) throw new HttpError(404, "Modelo não encontrado.");
      const input = z
        .object({
          id: uuid,
          name: z.string().trim().min(1).max(240),
          due: z.union([z.literal(""), z.iso.date()]).optional(),
        })
        .strict()
        .parse(await request.json());
      const prior = await db.get<Item>(`boards/${board.id}/items/${input.id}`);
      if (prior) {
        itemWrite(actor, board, prior);
        return json(prior);
      }
      return json(
        await saveItem(db, actor, board, input.id, {
          name: input.name,
          group: board.groups[0],
          department: template.department,
          description: template.description,
          priority: template.priority,
          values: template.values,
          due: input.due ?? "",
          owner: "",
          start: "",
        }),
        201,
      );
    }
  }
  return null;
}
