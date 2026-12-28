type ProposalWrite = { path: string; data: object; create?: boolean; updateTime?: string };
import { emailCall, emailEvent, emailOutbox } from "./email";
import { proposalResult } from "../shared/connector-links";
import { duplicateWarning, validateProposalPayload } from "./connector-tracking";
import { automaticCalendarIntent, scanGoogleCalendar } from "./calendar-sync";
import { calendarSyncStatus } from "../shared/calendar";
import { renameConnectorGroup } from "./connector-groups";
import { credentialActive } from "../shared/connector";
import { itemSnapshot } from "../shared/weekly";
import { automationActionsSchema } from "../shared/automations";
import { runAutomationChain } from "./automation-chain";
import { inboxSignal, proposalSignals } from "./inbox-signals";
import { optionsSchema, validateColumnValues } from "../shared/columns";
import * as Y from "yjs";
import { z } from "zod";
import { type Actor, boardAccess, boardWrite, itemWrite, interactive, operational } from "./auth";
import { DB, HttpError, id, now, digest } from "./db";
import {
  type Item,
  type Board,
  type Automation,
  type Member,
  type Document as WorkDocument,
  type Proposal,
  itemInput,
  newItem,
  statuses,
  dependsOnCycle,
  canAccess,
  canReviewProposal,
  isDepartmentTransfer,
} from "../shared/model";
import { expireProposal, proposalExpired, proposalNoticeWrites } from "./proposal-notifications";
export const boardInput = z.object({
  accessPolicy: z.enum(["shared", "department", "mesa"]).optional(),
  department: z.string().max(50).optional(),
  driveUrl: z.union([z.literal(""), z.url().startsWith("https://drive.google.com/")]).optional(),
  eventStart: z.union([z.literal(""), z.iso.date()]).optional(),
  eventEnd: z.union([z.literal(""), z.iso.date()]).optional(),
  dateNote: z.string().max(300).optional(),
  name: z.string().trim().min(1).max(120),
  description: z.string().max(3000),
  module: z.enum(["work", "crm", "dev", "service"]),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  workspace: z.string().max(120),
  folder: z.string().max(120).optional(),
  goal: z.number().min(0).max(1000000000).optional(),
  businessHours: z
    .object({
      start: z.number().int().min(0).max(23),
      end: z.number().int().min(1).max(24),
      days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
    })
    .refine((h) => h.end > h.start)
    .optional(),
  cannedResponses: z.array(z.string().min(1).max(3000)).max(30).optional(),
  groups: z.array(z.string().min(1).max(120)).min(1).max(100),
  columns: z
    .array(
      z.object({
        id: z.string().max(100),
        name: z.string().min(1).max(80),
        type: z.enum([
          "text",
          "number",
          "date",
          "checkbox",
          "formula",
          "link",
          "relation",
          "mirror", "select", "tags", "currency", "location",
        ]),
        options: optionsSchema.optional(),
        formula: z.string().max(500).optional(),
        targetBoardId: z
          .string()
          .regex(/^[\w-]+$/)
          .optional(),
        relationColumnId: z
          .string()
          .regex(/^[\w-]+$/)
          .optional(),
        mirrorColumnId: z.string().max(120).optional(),
      }),
    )
    .max(40),
  visibility: z.enum(["team", "private"]),
  memberIds: z.array(z.string()).max(50),
  teamIds: z
    .array(z.string().regex(/^[\w-]+$/))
    .max(20)
    .optional(),
  archived: z.boolean().optional(),
});
export async function saveBoard(
  db: DB,
  actor: Actor,
  boardId: string,
  body: unknown,
) {
  operational(actor);
  const input = boardInput.parse(body);
  if (input.columns.filter((c) => c.type === "relation").length > 5)
    throw new HttpError(400, "Use até cinco relações por quadro nesta versão.");
  for (const c of input.columns) {
    if (
      c.type === "relation" &&
      (!c.targetBoardId || c.targetBoardId === boardId)
    )
      throw new HttpError(400, "Selecione outro quadro para a relação.");
    if (
      c.type === "mirror" &&
      !input.columns.some(
        (r) => r.id === c.relationColumnId && r.type === "relation",
      )
    )
      throw new HttpError(400, "O espelho precisa de uma coluna de relação.");
  }
  const previousVersion = await db.versioned<Board>(`boards/${boardId}`);
  const previous = previousVersion?.data;
  if (previous) {
    await boardAccess(db, actor, boardId);
    boardWrite(actor, previous);
    for (const old of previous.columns.filter(c => ["select", "tags"].includes(c.type))) {
      const next = input.columns.find(c => c.id === old.id);
      if (!next || next.type !== old.type || (old.options ?? []).some(o => !next.options?.some(n => n.id === o.id && n.name === o.name)))
        throw new HttpError(400, "Use o editor de opções para renomear ou excluir valores em uso.");
    }

    if (
      actor.member.role !== "admin" &&
      (input.accessPolicy !== previous.accessPolicy || input.department !== previous.department || input.visibility !== previous.visibility ||
        JSON.stringify(input.memberIds) !==
          JSON.stringify(previous.memberIds) ||
        JSON.stringify(input.teamIds ?? []) !==
          JSON.stringify(previous.teamIds ?? []))
    )
      throw new HttpError(403, "Apenas administradores alteram permissões.");
  }
  if (!previous && actor.connector && actor.boardScope !== "all") throw new HttpError(403, "Criar quadros exige escopo de todos os quadros acessíveis.");
  if (!previous && actor.member.role !== "admin") throw new HttpError(403, "A mesa cria novos quadros.");
  if (!previous && !input.accessPolicy) input.accessPolicy=input.visibility==="private"?"mesa":"shared";
  if (input.accessPolicy === "mesa") { input.visibility = "private"; input.memberIds = []; input.teamIds = []; }
  if (input.visibility === "private" && !input.memberIds.includes(actor.uid))
    input.memberIds.push(actor.uid);
  const board: Board = {
    ...previous,
    ...input,
    id: boardId,
    createdAt: previous?.createdAt ?? now(),
    updatedAt: now(),
  };
  if (board.publicForm) board.publicForm = { ...board.publicForm, fields: board.publicForm.fields.map(f => {
    const column = board.columns.find(c => c.id === f.target && ["select", "tags"].includes(c.type));
    return column ? { ...f, options: (column.options ?? []).map(o => o.name) } : f;
  }) };
  await db.commit([{ path: `boards/${boardId}`, data: board, ...(previousVersion ? { updateTime: previousVersion.updateTime } : { create: true }) }]);
  return board;
}
export async function saveItem(
  db: DB,
  actor: Actor,
  board: Board,
  itemId: string,
  body: unknown,
  runAutomations = true,
  expectedUpdatedAt?: string,
  chain?: { revision: number; writes: { path: string; data: object; updateTime?: string; create?: boolean }[] },
  proposalWrites: ProposalWrite[] = [],
  createOnly = false,
  departmentTransferApproval = false,
) {
  operational(actor);
  const input = itemInput.parse(body);
  const boardVersion = await db.versioned<Board>(`boards/${board.id}`);
  if (boardVersion && boardVersion.data.updatedAt !== board.updatedAt) throw new HttpError(409, "As colunas mudaram; reabra o quadro.");

  const path = `boards/${board.id}/items/${itemId}`;
  const version = await db.versioned<Item>(path);
  const previous = version?.data;
  if (createOnly && previous) throw new HttpError(409, "Já existe um item com o identificador desta proposta. Confira o quadro antes de tentar novamente.");
  if(previous?.managedRecord)throw new HttpError(403,"Use o painel deste registro para preservar seus controles e histórico.");
  // Destination confirming a department-only transfer proposal: the item still
  // belongs to the origin, so the own-department edit rule would deadlock it.
  // The bypass is narrow: existing item, target is the reviewer's own department.
  const transferApproval = departmentTransferApproval && !!previous &&
    input.department === actor.member.department && previous.department !== input.department;
  if (departmentTransferApproval && !transferApproval)
    throw new HttpError(403, "Transferência inválida para esta diretoria.");
  if (!transferApproval)
    itemWrite(actor, board, previous ?? { owner: input.owner ?? "", department: input.department ?? board.department ?? "" });
  if (actor.member.role !== "admin" && board.accessPolicy) {
    if (input.department !== undefined && input.department !== previous?.department && input.department !== actor.member.department)
      throw new HttpError(403, "Uma diretoria não reatribui demandas direto para outra. Proponha a transferência (na tela do item ou pelo conector, mudando só a diretoria) para a diretoria de destino confirmar na caixa dela.");
  }
  if (expectedUpdatedAt && previous?.updatedAt !== expectedUpdatedAt)
    throw new HttpError(
      409,
      "Este item foi alterado por outra pessoa. Reabra os detalhes antes de salvar.",
    );
  const graphPath = `boardRevisions/${board.id}`;
  const graph = await db.versioned<{ revision: number }>(graphPath);
  if (chain && chain.revision !== (graph?.data.revision ?? 0)) throw new HttpError(409, "A cadeia mudou. Gere outra prévia.");
  const item: Item = {
    ...newItem(board.id, input.name, board.groups[0]),
    ...previous,
    ...input,
    department: input.department ?? previous?.department ?? board.department ?? "",
    id: itemId,
    boardId: board.id,
    createdAt: previous?.createdAt ?? now(),
    updatedAt: now(),
  };
  if (!board.groups.includes(item.group))
    throw new HttpError(400, "Grupo inválido.");
  if (board.accessPolicy && input.responsiblePerson && input.responsiblePerson !== previous?.responsiblePerson && !item.owner)
    throw new HttpError(400, "Selecione uma pessoa na lista de responsáveis; nomes livres novos não são aceitos.");
  if (board.accessPolicy) {
    if (!item.department) item.department = board.department || actor.member.department || "Mesa";
    item.dueToDefine = !item.due;
  }
  try { validateColumnValues(board, item.values); } catch (e) { throw new HttpError(400, (e as Error).message); }
  if (item.start && item.due && item.start > item.due)
    throw new HttpError(400, "O prazo deve ser igual ou posterior ao início.");
  let emailDepartment = item.department || board.department;
  if (item.owner) {
    if (!/^[\w-]{1,180}$/.test(item.owner))
      throw new HttpError(400, "Responsável inválido.");
    const member = await db.get<Member>(`members/${item.owner}`);
    if (!member?.active) throw new HttpError(400, "Responsável inválido.");
    if (board.accessPolicy) item.responsiblePerson = member.name;
    if (board.accessPolicy && (!input.department || (previous && input.owner !== previous.owner)) && board.accessPolicy === "shared" && member.department)
      item.department = member.department;
    if (actor.member.role !== "admin" && board.accessPolicy === "shared" && item.owner !== previous?.owner && member.department !== actor.member.department)
      throw new HttpError(403, "A mesa atribui responsáveis de outras diretorias.");
    emailDepartment ||= member.department;
    if (
      board.visibility === "private" &&
      member.role !== "admin" &&
      !board.memberIds.includes(member.id) &&
      !(board.teamIds ?? []).some((id) => (member.teamIds ?? []).includes(id))
    )
      throw new HttpError(400, "Responsável sem acesso ao quadro.");
  }
  if (item.parentId) {
    if (!/^[\w-]{1,180}$/.test(item.parentId))
      throw new HttpError(400, "Subtarefa inválida.");
    const parent = await db.get<Item>(
      `boards/${board.id}/items/${item.parentId}`,
    );
    if (!parent || parent.id === itemId || parent.parentId)
      throw new HttpError(400, "Subtarefa inválida: use apenas um nível.");
  }
  for (const c of board.columns.filter((c) => c.type === "relation")) {
    const targetId = item.values[c.id];
    if (targetId && targetId !== previous?.values[c.id]) {
      if (typeof targetId !== "string" || !/^[\w-]{1,180}$/.test(targetId))
        throw new HttpError(400, "Relação inválida.");
      await boardAccess(db, actor, c.targetBoardId!);
      if (!(await db.get(`boards/${c.targetBoardId}/items/${targetId}`)))
        throw new HttpError(400, "Item relacionado não encontrado.");
    }
  }
  if (item.dependencies.length) {
    const items = await db.list<Item>(`boards/${board.id}/items`, 1000);
    if (items.length >= 1000)
      throw new HttpError(
        400,
        "Validação de dependências requer lote menor que 1.000 itens.",
      );
    if (
      item.dependencies.some(
        (d) => !items.some((i) => i.id === d && !i.deleted),
      ) ||
      dependsOnCycle(items, itemId, item.dependencies)
    )
      throw new HttpError(400, "Dependências inválidas ou circulares.");
  }
  if (item.status === "Feito" && previous?.status !== "Feito")
    item.completedAt = now();
  if (item.status !== "Feito") delete item.completedAt;
  const confirmedProposal = proposalWrites.some(w => w.path.startsWith("proposals/") && (w.data as Proposal).state === "approved");
  if (confirmedProposal && !item.deleted && !item.archived && item.status !== "Feito") item.googleCalendar = automaticCalendarIntent(item);
  const activity = {
    changeKind: previous ? "updated" : "created",
    ...(previous ? {before:itemSnapshot(previous)} : {}),
    after:itemSnapshot(item),
    id: id(),
    boardId: board.id,
    itemId,
    text: previous
      ? `Item atualizado${previous.status !== item.status ? `: ${previous.status} → ${item.status}` : ""}`
      : "Item criado",
    author: actor.member.name,
    createdAt: now(),
  };
  const writes: {
    path: string;
    data: object;
    create?: boolean;
    updateTime?: string;
  }[] = [
    ...proposalWrites,
    ...(chain?.writes ?? []),
    ...(boardVersion ? [{ path: `boards/${board.id}`, data: boardVersion.data, updateTime: boardVersion.updateTime }] : []),
    {
      path,
      data: item,
      ...(version ? { updateTime: version.updateTime } : { create: true }),
    },
    {
      path: graphPath,
      data: { revision: (graph?.data.revision ?? 0) + 1 },
      ...(graph ? { updateTime: graph.updateTime } : { create: true }),
    },
    {
      path: `boards/${board.id}/activities/${activity.id}`,
      data: activity,
      create: true,
    },
  ];
  if (runAutomations) {
    const eventId = id();
    writes.push({
      path: `automationEvents/${eventId}`,
      data: {
        id: eventId,
        boardId: board.id,
        item,
        previous: previous ? { status: previous.status } : null,
        attempts: 0,
        createdAt: now(),
      },
      create: true,
    });
  }
  if (
    item.githubNumber &&
    previous &&
    (previous.status !== item.status ||
      previous.name !== item.name ||
      previous.description !== item.description)
  )
    writes.push({
      path: `outbox/github-${board.id}-${itemId}`,
      data: {
        id: `github-${board.id}-${itemId}`,
        userId: actor.uid,
        boardId: board.id,
        itemId,
        state: item.status === "Feito" ? "closed" : "open",
        createdAt: now(),
        attempts: 0,
      },
    });
  if (!previous || previous.owner !== item.owner || previous.department !== item.department) {
    writes.push(...emailOutbox(emailEvent(`assignment-${board.id}-${item.id}-${item.updatedAt}`, "assignment", board, item, emailDepartment)));
  }
  await db.commit(writes);
  if (item.googleCalendar && (confirmedProposal || previous?.googleCalendar) && db.env.GOOGLE_CLIENT_ID) {
    try {
      const calendar = await scanGoogleCalendar(db, board, item);
      if (calendar) item.googleCalendar = calendar;
    } catch { /* The saved intent remains available to the bounded scanner. */ }
  }
  return item;
}
export async function comment(
  db: DB,
  actor: Actor,
  boardId: string,
  itemId: string,
  text: string,
  commentId = id(),
  proposalWrites: ProposalWrite[] = [],
) {
  operational(actor);
  if (!/^[\w-]{1,180}$/.test(itemId))
    throw new HttpError(400, "Item inválido.");
  if (!text.trim() || text.length > 10000)
    throw new HttpError(400, "Escreva um comentário de até 10.000 caracteres.");
  const item = await db.get<Item>(`boards/${boardId}/items/${itemId}`);
  if (!item) throw new HttpError(404, "Item não encontrado.");
  itemWrite(actor, await boardAccess(db, actor, boardId), item);
  const c = {
    id: commentId,
    boardId,
    itemId,
    text: text.trim(),
    author: actor.member.name,
    createdAt: now(),
  };
  const activityId=id();
  await db.commit([...proposalWrites, {path:`boards/${boardId}/comments/${commentId}`,data:c},{path:`boards/${boardId}/activities/${activityId}`,data:{id:activityId,boardId,itemId,changeKind:"updated",before:itemSnapshot(item),after:itemSnapshot(item),text:"Comentário registrado",author:actor.member.name,createdAt:now()},create:true}]);
  const members = await db.list<Member>("members", 100);
  for (const member of members.filter(
    (m) => m.active && text.toLowerCase().includes("@" + m.name.toLowerCase()),
  )) {
    const a: Actor = {
      uid: member.id,
      member,
      connector: false,
      boardIds: [],
      scopes: [],
    };
    try {
      await boardAccess(db, a, boardId);
      await notify(
        db,
        member.id,
        boardId,
        `${actor.member.name} mencionou você: ${text.slice(0, 180)}`,
      );
    } catch {
      /* do not expose private comments */
    }
  }
  return c;
}
export async function notify(
  db: DB,
  userId: string,
  boardId: string,
  text: string,
  key = id(),
) {
  await db.commit([{ path: `notifications/${key}`, data: {
    pushState: "pending",
    id: key,
    userId,
    boardId,
    text,
    read: false,
    createdAt: now(),
  } }, inboxSignal(userId)]);
}
export async function automate(
  db: DB,
  board: Board,
  item: Item,
  previous?: Pick<Item, "status"> | null,
  overdue = false,
  cachedRules?: Automation[],
) {
  if (board.readOnly) return;
  const latest = await db.versioned<Item>(
    `boards/${board.id}/items/${item.id}`,
  );
  if (!latest || latest.data.deleted || latest.data.archived) return;
  const owner = latest.data.owner
    ? await db.get<Member>(`members/${latest.data.owner}`)
    : null;
  let changed = false;
  const rules = cachedRules ?? await db.list<Automation>(`boards/${board.id}/automations`, 10);
  for (const rule of rules.filter(
    (r) =>
      r.enabled &&
      (overdue
        ? r.trigger === "overdue"
        : (!previous && r.trigger === "created") ||
          (r.trigger === "status" &&
            previous?.status !== item.status &&
            ruleStatus(r, item))),
  )) {
    if (db.requestCount >= 32) return false;
    const key = `${rule.id}-${item.id}-${overdue ? item.due : item.updatedAt}`;
    if (await db.get(`automationRuns/${key}`)) continue;
    if (rule.actions?.length) {
      if (db.requestCount >= 23) return false;
      await runAutomationChain(db, board, item, rule, key);
      continue;
    }
    const run = {
      id: key,
      boardId: board.id,
      itemId: item.id,
      ruleId: rule.id,
      createdAt: now(),
      state: "done",
    };
    if (rule.action === "status") {
      if (!statuses.includes(rule.value as any)) continue;
      if (changed || latest.data.updatedAt !== item.updatedAt) {
        await db.set(`automationRuns/${key}`, {
          ...run,
          state: "skipped",
          reason:
            "Item atualizado depois do gatilho ou outra regra de status já executada.",
        });
        continue;
      }
      const updated: Item = {
        ...latest.data,
        status: rule.value as Item["status"],
        updatedAt: now(),
      };
      if (updated.status === "Feito") updated.completedAt = now();
      else delete updated.completedAt;
      const graph = await db.versioned<{revision:number}>(`boardRevisions/${board.id}`);
      const activityId = id();
      await db.commit([
        {path:`boardRevisions/${board.id}`,data:{revision:(graph?.data.revision ?? 0)+1},...(graph?{updateTime:graph.updateTime}:{create:true})},
        {path:`boards/${board.id}/activities/${activityId}`,data:{id:activityId,boardId:board.id,itemId:item.id,changeKind:"updated",before:itemSnapshot(latest.data),after:itemSnapshot(updated),text:`Automação ${rule.name}: status → ${updated.status}`,author:"Automação",createdAt:now()},create:true},
        {
          path: `boards/${board.id}/items/${item.id}`,
          data: updated,
          updateTime: latest.updateTime,
        },
        { path: `automationRuns/${key}`, data: run, create: true },
      ]);
      changed = true;
    } else if (
      owner?.active &&
      canAccess(board, owner.id, owner.role, owner.teamIds)
    ) {
      const notification = {
        id: await digest(key),
        userId: owner.id,
        boardId: board.id,
        text: rule.value,
        read: false,
        createdAt: now(),
      };
      const notificationActivity = id();
      await db.commit([
        {path:`boards/${board.id}/activities/${notificationActivity}`,data:{id:notificationActivity,boardId:board.id,itemId:item.id,text:`Automação ${rule.name}: notificação ao responsável`,author:"Automação",createdAt:now()},create:true},
        { path: `notifications/${notification.id}`, data: notification },
        inboxSignal(owner.id),
        { path: `automationRuns/${key}`, data: run, create: true },
      ]);
    } else {
      await db.set(`automationRuns/${key}`, {
        ...run,
        state: "skipped",
        reason: "Sem responsável ativo com acesso ao quadro.",
      });
    }
  }
}
export async function processAutomationEvent(db: DB, batchSize = 1) {
  const events = await db.list<any>("automationEvents", Math.min(5, Math.max(1, batchSize)));
  for (const event of events) {
    // Leave room for ten rules, the event acknowledgement and token refresh.
    if (db.requestCount >= 18) break;
    try {
      if (event.emailOnly) {
        if (!db.env.EMAIL_QUEUE) continue;
        await emailCall(db.env, "/enqueue", {event:event.email});
        await db.remove(`automationEvents/${event.id}`);
        continue;
      }
      const board = await db.get<Board>(`boards/${event.boardId}`);
      if (board && !board.archived)
        if (await automate(db, board, event.item, event.previous) === false) break;
      if (event.email) {
        if (!db.env.EMAIL_QUEUE) continue;
        await emailCall(db.env, "/enqueue", {event:event.email});
      }
      await db.remove(`automationEvents/${event.id}`);
    } catch (e) {
      if (event.emailOnly || event.email) { console.error("email_outbox_retry", event.id); continue; }
      if (event.attempts >= 3) {
        await db.set(`automationRuns/failed-${event.id}`, {
          id: "failed-" + event.id,
          boardId: event.boardId,
          itemId: event.item.id,
          state: "failed",
          createdAt: now(),
          error: e instanceof Error ? e.message : "Falha na execução",
        });
        await db.remove(`automationEvents/${event.id}`);
      } else
        await db.set(`automationEvents/${event.id}`, {
          ...event,
          attempts: event.attempts + 1,
        });
    }
  }
}
const ruleStatus = (r: Automation, i: Item) => r.condition === i.status;
export async function saveChild(
  db: DB,
  actor: Actor,
  board: Board,
  kind: string,
  childId: string,
  body: any,
  expectedUpdatedAt?: string,
) {
  operational(actor);
  const path = `boards/${board.id}/${kind}/${childId}`;
  if (kind === "items")
    return saveItem(db, actor, board, childId, body, true, expectedUpdatedAt);
  if (kind === "comments")
    return comment(
      db,
      actor,
      board.id,
      z.string().parse(body.itemId),
      z.string().parse(body.text),
      childId,
    );
  boardWrite(actor, board);
  if (kind === "automations") {
    const catalogPath = `automationCatalogs/${board.id}`;
    const catalog = await db.versioned<{revision:number}>(catalogPath);
    const rules = await db.list<Automation>(
      `boards/${board.id}/automations`,
      11,
    );
    if (!rules.some((r) => r.id === childId) && rules.length >= 10)
      throw new HttpError(
        400,
        "O limite desta versão é de 10 automações por quadro para respeitar a infraestrutura gratuita.",
      );
    const data = z
      .object({
        name: z.string().min(1).max(120),
        trigger: z.enum(["status", "overdue", "created"]),
        condition: z.string().max(240),
        action: z.enum(["notify", "status"]),
        value: z.string().min(1).max(500),
        enabled: z.boolean(),
        actions: automationActionsSchema.optional(),
      })
      .parse(body);
    const priorRule = await db.versioned<Automation>(path);
    if (data.actions) {
      interactive(actor);
      for (const action of data.actions) if (action.type === "create") boardWrite(actor, await boardAccess(db, actor, action.boardId));
    }
    const value = { ...data, id: childId, boardId: board.id, createdBy: actor.uid };
    await db.commit([{path,data:value,...(priorRule?{updateTime:priorRule.updateTime}:{create:true})},{path:catalogPath,data:{revision:(catalog?.data.revision ?? 0)+1},...(catalog?{updateTime:catalog.updateTime}:{create:true})}]);
    return value;
  }
  if (kind === "documents") {
    const input = z
      .object({
        title: z.string().trim().min(1).max(240),
        content: z.string().max(600000),
      })
      .parse(body);
    for (let attempt = 0; attempt < 3; attempt++) {
      const prior = await db.versioned<WorkDocument>(path);
      const doc = new Y.Doc();
      try {
        if (prior?.data.content)
          Y.applyUpdate(
            doc,
            Uint8Array.from(atob(prior.data.content), (c) => c.charCodeAt(0)),
          );
        if (input.content)
          Y.applyUpdate(
            doc,
            Uint8Array.from(atob(input.content), (c) => c.charCodeAt(0)),
          );
        const content = btoa(
          Array.from(Y.encodeStateAsUpdate(doc), (b) =>
            String.fromCharCode(b),
          ).join(""),
        );
        const result = {
          id: childId,
          boardId: board.id,
          title: input.title,
          content,
          updatedAt: now(),
        };
        try {
          await db.commit([
            {
              path,
              data: result,
              ...(prior ? { updateTime: prior.updateTime } : { create: true }),
            },
          ]);
          return result;
        } catch (e) {
          if (!(e instanceof HttpError) || e.status !== 409 || attempt === 2)
            throw e;
        }
      } finally {
        doc.destroy();
      }
    }
  }
  throw new HttpError(404, "Recurso não encontrado.");
}
export async function approveProposal(
  db: DB,
  actor: Actor,
  proposalId: string,
  approve: boolean,
  allowDuplicate = false,
) {
  interactive(actor);
  const p = await db.versioned<Proposal>(`proposals/${proposalId}`);
  if (!p)
    throw new HttpError(404, "Proposta não encontrada.");
  const reviewBoard = await boardAccess(db, actor, p.data.boardId).catch(() => { throw new HttpError(404, "Proposta não encontrada."); });
  if (!canReviewProposal(reviewBoard, actor.member, p.data.userId, p.data.department ?? String(p.data.payload?.department ?? ""))) throw new HttpError(403, "Sem permissão para confirmar esta proposta.");
  if (proposalExpired(p.data)) { await expireProposal(db, p.data); return proposalResult({ ...p.data, state: "expired" }, db.env.APP_ORIGIN); }
  if (p.data.state !== "pending") return proposalResult(p.data, db.env.APP_ORIGIN);
  const tokenId = String((p.data as any).tokenId ?? "");
  const token = tokenId
    ? await db.get<any>(`connectorTokens/${tokenId}`)
    : null;
  // Interactive proposals (department transfer proposed on screen) carry no
  // connector credential; the proposer's active membership is the authority.
  const interactiveProposal = p.data.source === "interactive" && !tokenId;
  if (approve && !interactiveProposal && (!token || !credentialActive(token) || !token.scopes?.includes("propose")))
    throw new HttpError(
      403,
      "A credencial que criou esta proposta foi revogada ou expirou.",
    );
  if (approve) {
    const proposer = await db.get<Member>(`members/${p.data.userId}`);
    if (!proposer?.active) throw new HttpError(403, "Acesso de origem revogado.");
    const originActor: Actor = interactiveProposal
      ? { uid: proposer.id, member: proposer, connector: false, scopes: [], boardIds: [] }
      : { uid: proposer.id, member: proposer, connector: true, scopes: token.scopes ?? [], boardIds: token.boardIds ?? [], boardScope: token.boardScope ?? "selected", tokenId };
    const sourceBoard = await boardAccess(db, originActor, p.data.boardId);
    if (["create", "update"].includes(p.data.action)) {
      const current = p.data.action === "update" ? await db.get<Item>(`boards/${sourceBoard.id}/items/${p.data.itemId}`) : null;
      const transfer = !!current && isDepartmentTransfer(p.data.action, p.data.payload, current.department) &&
        (proposer.role === "admin" || current.department === proposer.department);
      await validateProposalPayload(db, originActor, sourceBoard, p.data.payload, transfer);
    }
    if (p.data.action === "rename_group") boardWrite(originActor, sourceBoard);
    else {
      const sourceItem = p.data.action === "create" ? { owner: String(p.data.payload.owner ?? ""), department: String(p.data.payload.department ?? sourceBoard.department ?? "") } : await db.get<Item>(`boards/${sourceBoard.id}/items/${p.data.itemId}`);
      if (!sourceItem) throw new HttpError(404, "Item de origem não encontrado.");
      itemWrite(originActor, sourceBoard, sourceItem);
    }
  }
  if (approve && p.data.action === "create" && !allowDuplicate) {
    const warning = await duplicateWarning(db, reviewBoard, p.data.payload);
    if (warning.count) throw new HttpError(409, "Há demanda aberta semelhante. Confira o quadro e confirme conscientemente com allowDuplicate=true.");
  }
  const signals = await proposalSignals(db, reviewBoard, p.data.userId, p.data.department ?? String(p.data.payload?.department ?? ""));
  if (!approve) {
    const transfer = isDepartmentTransfer(p.data.action, p.data.payload, String(p.data.before?.department ?? ""));
    const originNotice = transfer && p.data.userId !== actor.uid ? [{
      path: `notifications/proposal-rejected-${proposalId}`,
      data: {
        id: `proposal-rejected-${proposalId}`, userId: p.data.userId, boardId: p.data.boardId,
        proposalId, proposalEvent: "rejected",
        text: `Transferência recusada: "${p.data.itemName ?? "demanda"}" continua na sua diretoria.`,
        read: false, createdAt: now(), pushState: "pending",
      },
    }, inboxSignal(p.data.userId)] : [];
    await db.commit([
      {
        path: `proposals/${proposalId}`,
        data: { ...p.data, state: "rejected", reviewedBy: actor.uid, reviewedAt: now(), updatedAt: now() },
        updateTime: p.updateTime,
      },
      ...signals,
      ...originNotice,
    ]);
    return proposalResult({ ...p.data, state: "rejected", reviewedAt: now(), updatedAt: now() }, db.env.APP_ORIGIN);
  }
  const board = reviewBoard;
  const proposal = p.data;
  // The effect and review share one Firestore commit, guarded by the pending version.
  // No intermediate state can hide an unexecuted proposal or strand it on timeout.
  const writes: ProposalWrite[] = [{ path: `proposals/${proposalId}`, data: {
    ...proposal, state: "approved", executedAt: now(), reviewedBy: actor.uid, reviewedAt: now(), updatedAt: now(),
  }, updateTime: p.updateTime }, ...signals];
  let appliedItem: Item | undefined;
  if (proposal.action === "rename_group") {
    await renameConnectorGroup(db, actor, board.id, proposal.payload, proposal.id, writes);
  } else if (proposal.action === "comment") {
    await comment(db, actor, board.id, proposal.itemId, String(proposal.payload.text ?? ""), proposal.id, writes);
  } else {
    const previous = ["update", "archive"].includes(proposal.action)
      ? await db.get<Item>(`boards/${board.id}/items/${proposal.itemId}`) : null;
    if (["update", "archive"].includes(proposal.action) && (!previous || previous.deleted || previous.archived)) throw new HttpError(404, "Item não encontrado ou arquivado.");
    const transferApproval = !!previous && actor.member.role !== "admin" &&
      isDepartmentTransfer(proposal.action, proposal.payload, previous.department) &&
      proposal.payload.department === actor.member.department;
    appliedItem = await saveItem(db, actor, board, proposal.itemId, {
      ...previous, ...proposal.payload,
      ...(proposal.action === "archive" ? { archived: true } : {}),
      ...(proposal.payload.values ? { values: { ...(previous?.values ?? {}), ...(proposal.payload.values as Item["values"]) } } : {}),
    }, true, proposal.sourceUpdatedAt, undefined, writes, proposal.action === "create", transferApproval);
  }
  return { ...proposalResult(writes[0].data as Proposal, db.env.APP_ORIGIN),
    ...(appliedItem ? { calendarSync: calendarSyncStatus(appliedItem, ["synced", "removed"].includes(appliedItem.googleCalendar?.syncState ?? "")) } : {}) };
}

export async function proposeDepartmentTransfer(
  db: DB,
  actor: Actor,
  board: Board,
  itemId: string,
  targetDepartment: string,
) {
  interactive(actor);
  if (board.accessPolicy !== "shared")
    throw new HttpError(403, "Transferência entre diretorias vale para quadros compartilhados.");
  const item = await db.get<Item>(`boards/${board.id}/items/${itemId}`);
  if (!item || item.deleted || item.archived || item.managedRecord)
    throw new HttpError(404, "Item não encontrado ou arquivado.");
  const payload = { department: targetDepartment };
  if (!isDepartmentTransfer("update", payload, item.department))
    throw new HttpError(400, "Escolha uma diretoria de destino diferente da atual.");
  if (actor.member.role !== "admin" && item.department !== actor.member.department)
    throw new HttpError(403, "Só a diretoria de origem propõe a transferência desta demanda.");
  const proposal: Proposal = {
    id: id(), userId: actor.uid, boardId: board.id, itemId, action: "update",
    payload, state: "pending", createdAt: now(), updatedAt: now(),
    idempotencyKey: `transfer-${itemId}-${targetDepartment}`,
    source: "interactive", credentialName: actor.member.name,
    boardName: board.name, itemName: item.name, department: targetDepartment,
    sourceUpdatedAt: item.updatedAt,
    before: { department: item.department }, after: { department: targetDepartment },
  };
  await db.commit([
    { path: `proposals/${proposal.id}`, data: proposal, create: true },
    ...await proposalNoticeWrites(db, board, proposal),
  ]);
  return proposalResult(proposal, db.env.APP_ORIGIN);
}
