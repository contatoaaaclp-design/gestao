import { emailRoute, emailCall } from "./email";
import { connectorResponse, clearConnectorCache } from "./connector-cache";
import { connectorTracking, presentProposal, presentItems, proposalVisible, validateProposalPayload, editProposal, duplicateWarning, proposalFingerprint } from "./connector-tracking";
import { googleRoute } from "./google";
import { disconnectProvider } from "./integrations";
export { EmailQueue } from "./email-queue";
import { renameGroupInput, validateGroupRename } from "./connector-groups";
import { connectorOverview, rebuildOverview } from "./connector-overview";
import { connectorOperations } from "./connector-operations";
import { dashboardRoute } from "./dashboard";
import { dependenciesRoute } from "./dependencies";
import { guestRoute, publicGuest } from "./guest";
import { boardBackupKinds } from "../shared/backup";
import { meetingsRoute } from "./meetings";
import { weeklyRoute } from "./weekly";
import{eventOperationsRoute}from"./event-operations";
import{productsRoute}from"./products";
import{institutionalRoute}from"./institutional";
import{budgetRoute}from"./budget";
import { readInbox } from "./inbox";
import { inboxSignal } from "./inbox-signals";
import { createCredential } from "./credentials";
import { museInputForBoard } from "../shared/muse";
import { categoryRoute } from "./columns";
import { publicForm as servePublicForm, manageForm, formCsv } from "./forms";
import { z } from "zod";
import { boardReadRoute } from "./board-read";
import { DB, HttpError, digest, id, now, type Env } from "./db";
import {
  authenticate,
  firebaseIdentity,
  boardAccess,
  interactive,
  admin,
  boardWrite,
  itemWrite,
  type Actor,
} from "./auth";
import {
  type Board,
  type Member,
  type Item,
  type Proposal,
  canAccess,
  canEditItem,
  canReviewProposal,
  isDepartmentTransfer,
  localDate,
  overdue,
} from "../shared/model";
import {
  saveBoard,
  saveChild,
  approveProposal,
  proposeDepartmentTransfer,
  processAutomationEvent,
} from "./operations";
import {
  oauthStart,
  oauthCallback,
  integrationStatus,
  githubSync,
  flushOutbox,
  syncConnections,
  githubWebhook,
  flushGithubEvent,
} from "./integrations";
import { startUpload, completeUpload, downloadFile } from "./files";
import { openapi } from "./openapi";
import { scanDeadlines } from "./scheduler";
import { marineRoute } from "./marine";
import { backupRoute, tickBackup } from "./backups";
import { handoverRoute } from "./handover";
import { pushRoute, flushPush } from "./push";
import { financeRoute } from "./finance";
import { discoveryPage } from "./discovery";
import { recurrenceRoute, scanRecurrences } from "./recurrence";
import { navigationRoute } from "./navigation";
import { proposalNoticeWrites, scanProposalExpiry, proposalExpired } from "./proposal-notifications";
import { departmentAccounts } from "../shared/marine";
const json = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
async function body(request: Request, allowEmpty = false) {
  if (Number(request.headers.get("Content-Length") ?? 0) > 1000000)
    throw new HttpError(413, "Solicitação muito grande.");
  const text = await request.text();
  if (text.length > 1000000)
    throw new HttpError(413, "Solicitação muito grande.");
  try {
    if (allowEmpty && !text.trim()) return {};
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "JSON inválido.");
  }
}
const safeId = (value: string) => {
  if (!/^[\w@.+-]{1,180}$/.test(value))
    throw new HttpError(400, "Identificador inválido.");
  return value;
};
async function rateLimit(db: DB, key: string, max: number) {
  const bucket = Math.floor(Date.now() / 600000);
  const path = `rateLimits/${await digest(key + "-" + bucket)}`;
  for (let n = 0; n < 3; n++) {
    const prior = await db.versioned<any>(path);
    if ((prior?.data.count ?? 0) >= max)
      throw new HttpError(
        429,
        "Limite temporário atingido. Tente novamente em alguns minutos.",
      );
    try {
      await db.commit([
        {
          path,
          data: {
            id: path.split("/").at(-1),
            count: (prior?.data.count ?? 0) + 1,
            expiresAt: new Date((bucket + 2) * 600000).toISOString(),
          },
          ...(prior ? { updateTime: prior.updateTime } : { create: true }),
        },
      ]);
      return;
    } catch (e) {
      if (!(e instanceof HttpError) || e.status !== 409 || n === 2) throw e;
    }
  }
}
export async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/v1/, "");
  const method = request.method;
  const db = new DB(env);
  if (path === "/integrations/github/webhook" && method === "POST")
    return json(await githubWebhook(request, db), 202);
  if (path === "/openapi.json")
    return json(openapi(env.APP_ORIGIN || url.origin));
  if (path === "/status")
    return json({ service: "Farol", configured: !!env.FIREBASE_PROJECT_ID });
  if (path === "/version") return json({ commit: env.RELEASE_COMMIT ?? "", publishedAt: env.RELEASE_DATE ?? "" });
  const callback = path.match(/^\/integrations\/(google|github)\/callback$/);
  if (callback && method === "GET") return oauthCallback(db, callback[1], url);
  const publicForm = url.pathname.match(/^\/forms\/([\w-]+)$/);
  const guest = url.pathname.match(/^\/guest\/([\w-]+)$/);
  if (guest) return publicGuest(request, db, guest[1]);
  if (publicForm) return servePublicForm(request, db, publicForm[1], () => rateLimit(db, "form-" + (request.headers.get("CF-Connecting-IP") ?? "local"), 5));
  if (path === "/session" && method === "POST") {
    const identity = await firebaseIdentity(request, env);
    const memberVersion = await db.versioned<Member>(`members/${identity.uid}`);
    const member = memberVersion?.data;
    if (member?.active) return json({ ok: true });
    const invitationPath = `invitations/${await digest(identity.email)}`;
    const invite = await db.versioned<any>(invitationPath);
    if (!invite || invite.data.used || invite.data.expiresAt < now())
      throw new HttpError(403, "Não há um convite ativo para este e-mail.");
    if (member && !invite.data.handoverId) throw new HttpError(403, "Seu acesso está suspenso.");
    const members = await db.list<Member>("members", 21);
    if (members.filter((m) => m.active).length >= 20)
      throw new HttpError(409, "Limite inicial de 20 membros atingido.");
    const teamWrites = [];
    for (const teamId of invite.data.teamIds ?? []) {
      if (!/^[\w-]{1,180}$/.test(teamId)) throw new HttpError(400,"Equipe do convite inválida.");
      const team = await db.versioned<any>(`teams/${teamId}`);
      if (team) teamWrites.push({path:`teams/${teamId}`,data:{...team.data,memberIds:[...new Set([...(team.data.memberIds ?? []),identity.uid])]},updateTime:team.updateTime});
    }
    await db.commit([
      ...teamWrites,
      {
        path: `members/${identity.uid}`,
        data: {
          id: identity.uid,
          email: identity.email,
          name: invite.data.name || identity.name,
          role: invite.data.role,
          active: true,
          capacity: invite.data.capacity ?? 0,
          department: invite.data.department ?? "",
          teamIds: invite.data.teamIds ?? [],
        },
        ...(memberVersion ? { updateTime: memberVersion.updateTime } : { create: true }),
      },
      {
        path: invitationPath,
        data: { ...invite.data, used: true },
        updateTime: invite.updateTime,
      },
    ]);
    return json({ ok: true });
  }
  const actor = await authenticate(request, env, db);
  if (path.startsWith("/connector/") && !path.startsWith("/connector/tokens")) {
    if (!actor.connector)
      throw new HttpError(403, "Use uma credencial de conector.");
    return connectorResponse(request, db, actor, () => connector(request, db, actor, path, url));
  }
  interactive(actor);
  if (!["GET", "HEAD"].includes(method)) clearConnectorCache();
  const proposalEdit = path.match(/^\/proposals\/([\w-]+)$/);
  if (proposalEdit && method === "PATCH") return json(await editProposal(request, db, actor, proposalEdit[1], await body(request)));
  if (proposalEdit && method === "GET") {
    const p = await db.get<Proposal>(`proposals/${proposalEdit[1]}`);
    if (!p) throw new HttpError(404, "Proposta não encontrada.");
    const board = await boardAccess(db, actor, p.boardId);
    if (!canReviewProposal(board, actor.member, p.userId, p.department ?? String(p.payload.department ?? ""))) throw new HttpError(404, "Proposta não encontrada.");
    return json({ ...presentProposal(p, db), ...(p.action === "create" ? { duplicateWarning: await duplicateWarning(db, board, p.payload) } : {}) });
  }
  const emailResponse = await emailRoute(request, db, actor, path);
  if(emailResponse) return emailResponse;
  const overviewPreparation = await rebuildOverview(request, db, actor, path);
  if (overviewPreparation) return overviewPreparation;
  const dashboardResponse = await dashboardRoute(request, db, actor, path);
  if (dashboardResponse) return dashboardResponse;
  const dependenciesResponse = await dependenciesRoute(request, db, actor, path);
  if (dependenciesResponse) return dependenciesResponse;
  const guestResponse = await guestRoute(request, db, actor, path);
  if (guestResponse) return guestResponse;
  const meetingsResponse = await meetingsRoute(request,db,actor,path);
  if(meetingsResponse)return meetingsResponse;
  const weeklyResponse = await weeklyRoute(request,db,actor,path);
  if(weeklyResponse)return weeklyResponse;
  const eventResponse=await eventOperationsRoute(request,db,actor,path);if(eventResponse)return eventResponse;
  const productResponse=await productsRoute(request,db,actor,path);if(productResponse)return productResponse;
  const institutionalResponse=await institutionalRoute(request,db,actor,path);if(institutionalResponse)return institutionalResponse;
  const budgetResponse=await budgetRoute(request,db,actor,path);if(budgetResponse)return budgetResponse;
  const boardReadResponse = await boardReadRoute(request, db, actor, path);
  if (boardReadResponse) return boardReadResponse;
  const backupResponse = await backupRoute(request, db, actor, path);
  if (backupResponse) return backupResponse;
  const handoverResponse = await handoverRoute(request, db, actor, path);
  if (handoverResponse) return handoverResponse;
  const pushResponse = await pushRoute(request, db, actor, path);
  if (pushResponse) return pushResponse;
  const financeResponse = await financeRoute(request, db, actor, path);
  if (financeResponse) return financeResponse;
  const recurrenceResponse = await recurrenceRoute(request, db, actor, path);
  if (recurrenceResponse) return recurrenceResponse;
  const navigationResponse = await navigationRoute(request, db, actor, path);
  if (navigationResponse) return navigationResponse;
  if (path === "/search" && method === "GET") return json(await discoveryPage(db, actor, url));
  if (path === "/calendar" && method === "GET") return json(await discoveryPage(db, actor, url));
  const marineResponse = await marineRoute(request, db, actor, path);
  if (marineResponse) return marineResponse;
  if (path === "/boards" && method === "GET") return json((await db.list<Board>("boards", 1000)).filter(b => canAccess(b, actor.uid, actor.member.role, actor.member.teamIds)));
  if (path === "/inbox" && method === "GET") return json(await readInbox(db, actor));
  if (path === "/proposals" && method === "GET") return json((await readInbox(db, actor, "proposals")).proposals);
  if (path === "/notifications" && method === "GET") return json((await readInbox(db, actor, "notifications")).notifications);
  if (path === "/health")
    return json({
      firebase: !!env.FIREBASE_CLIENT_EMAIL,
      storage: !!env.SUPABASE_URL && !!env.SUPABASE_SERVICE_ROLE_KEY,
      integrations: {
        google: !!env.GOOGLE_CLIENT_ID && !!env.GOOGLE_CLIENT_SECRET,
        github: !!env.GITHUB_CLIENT_ID && !!env.GITHUB_CLIENT_SECRET,
      },
    });
  if (path === "/invitations" && method === "POST") {
    admin(actor);
    const input = z
      .object({
        email: z.email(),
        name: z.string().trim().min(1).max(120),
        role: z.enum(["admin", "member"]),
        department: z.enum(["", "Mesa", "Esportes", "Eventos", "Marketing", "Sociocultural", "Produtos"]).optional(),
      })
      .parse(await body(request));
    const email = input.email.toLowerCase();
    const fixedAccount = departmentAccounts.find(a=>a.email===email);
    if (fixedAccount && fixedAccount.role !== input.role) throw new HttpError(400,"As contas da mesa e das diretorias devem manter seus papéis definidos.");
    if (fixedAccount) input.department = fixedAccount.department;
    await db.set(`invitations/${await digest(email)}`, {
      ...input,
      email,
      expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
      used: false,
      createdAt: now(),
      teamIds: input.department && input.department !== "Mesa" ? ["dir-" + input.department.toLowerCase()] : [],
    });
    return json({ ok: true }, 201);
  }
  const memberRoute = path.match(/^\/members\/([\w-]+)$/);
  const teamRoute = path.match(/^\/teams\/([\w-]+)$/);
  if (teamRoute && method === "PUT") {
    admin(actor);
    const input = z
      .object({
        name: z.string().trim().min(1).max(120),
        memberIds: z.array(z.string().regex(/^[\w-]+$/)).max(20),
      })
      .parse(await body(request));
    const members = await db.list<Member>("members", 100);
    const fixedTeam = departmentAccounts.find(a=>a.teamId===teamRoute[1]);
    if (fixedTeam && (input.name !== fixedTeam.department || input.memberIds.some(uid=>members.find(m=>m.id===uid)?.email !== fixedTeam.email))) throw new HttpError(400,"Esta equipe está vinculada à conta institucional definida para a gestão.");
    if (
      input.memberIds.some(
        (uid) => !members.some((m) => m.id === uid && m.active),
      )
    )
      throw new HttpError(400, "Membro inválido na equipe.");
    const lock = await db.versioned<{ revision: number }>(
      "organization/teamRevision",
    );
    const writes: {
      path: string;
      data: object;
      create?: boolean;
      updateTime?: string;
    }[] = [
      { path: `teams/${teamRoute[1]}`, data: { id: teamRoute[1], ...input } },
      {
        path: "organization/teamRevision",
        data: { revision: (lock?.data.revision ?? 0) + 1 },
        ...(lock ? { updateTime: lock.updateTime } : { create: true }),
      },
    ];
    for (const m of members) {
      const contains = input.memberIds.includes(m.id);
      const before = (m.teamIds ?? []).includes(teamRoute[1]);
      if (contains !== before) {
        const version = await db.versioned<Member>(`members/${m.id}`);
        if (!version) continue;
        writes.push({
          path: `members/${m.id}`,
          data: {
            ...version.data,
            teamIds: contains
              ? [...(version.data.teamIds ?? []), teamRoute[1]]
              : (version.data.teamIds ?? []).filter(
                  (id) => id !== teamRoute[1],
                ),
            ...(teamRoute[1].startsWith("dir-") && contains ? { department: input.name } : {}),
          },
          updateTime: version.updateTime,
        });
      }
    }
    await db.commit(writes);
    return json({ ok: true });
  }
  if (memberRoute && method === "PUT") {
    admin(actor);
    if (memberRoute[1] === actor.uid)
      throw new HttpError(
        400,
        "Use outro administrador para alterar sua própria conta.",
      );
    const input = z
      .object({
        active: z.boolean(),
        role: z.enum(["admin", "member"]),
        capacity: z.number().min(0).max(168),
      })
      .parse(await body(request));
    const previous = await db.get<Member>(`members/${memberRoute[1]}`);
    if (!previous) throw new HttpError(404, "Membro não encontrado.");
    const fixedProfile=departmentAccounts.find(a=>a.email===previous.email);
    if(fixedProfile?.role === "member" && input.role === "admin") throw new HttpError(400,"Contas de diretoria não podem receber administração da mesa.");
    await db.set(`members/${memberRoute[1]}`, { ...previous, ...input });
    return json({ ok: true });
  }
  if (path === "/connector/tokens") {
    if (method === "GET")
      return json(
        (
          await db.query<any>(
            "connectorTokens",
            [{ field: "userId", value: actor.uid }],
            100,
          )
        ).map(({ id, name, scopes, boardIds, boardScope, expiresAt, revoked }) => ({
          id,
          name,
          scopes,
          boardIds,
          boardScope: boardScope ?? "selected",
          expiresAt,
          revoked,
        })),
      );
    if (method === "POST") {
      return json(await createCredential(db, actor, await body(request)), 201);
    }
  }
  const revoke = path.match(/^\/connector\/tokens\/([\w-]+)$/);
  if (revoke && method === "DELETE") {
    const t = await db.get<any>(`connectorTokens/${revoke[1]}`);
    if (t?.userId !== actor.uid)
      throw new HttpError(404, "Credencial não encontrada.");
    await db.set(`connectorTokens/${revoke[1]}`, { ...t, revoked: true });
    return json({ ok: true });
  }
  const proposal = path.match(/^\/proposals\/([\w-]+)\/(approve|reject)$/);
  if (proposal && method === "POST") {
    const options = z.object({ allowDuplicate: z.boolean().optional() }).strict().parse(await body(request, true));
    return json(
      await approveProposal(db, actor, proposal[1], proposal[2] === "approve", options.allowDuplicate),
    );
  }
  if (path === "/integrations" && method === "GET")
    return json(await integrationStatus(db, actor.uid));
  const start = path.match(/^\/integrations\/(google|github)\/start$/);
  if (start && method === "POST")
    return json(await oauthStart(db, actor, start[1]));
  const disconnect = path.match(/^\/integrations\/(google|github)$/);
  if (disconnect && method === "DELETE") {
    await disconnectProvider(db, actor, disconnect[1]);
    return json({ ok: true });
  }
  if (/^\/integrations\/google\/(activity|tickets|tickets\/sync|send|events)$/.test(path)) throw new HttpError(409, "Use as ações de Agenda e Drive no item. Gmail não faz parte desta conexão.");
  const googleResponse = await googleRoute(request, db, actor, path);
  if (googleResponse) return googleResponse;
  if (path === "/integrations/github/sync" && method === "POST") {
    const input = z
      .object({ repo: z.string(), boardId: z.string() })
      .parse(await body(request));
    return json(await githubSync(db, actor, input.repo, safeId(input.boardId)));
  }
  const notification = path.match(/^\/notifications\/([\w-]+)$/);
  if (notification && method === "PUT") {
    const n = await db.get<any>(`notifications/${notification[1]}`);
    if (n?.userId !== actor.uid)
      throw new HttpError(404, "Notificação não encontrada.");
    await db.commit([{ path: `notifications/${notification[1]}`, data: { ...n, read: true } }, inboxSignal(actor.uid)]);
    return json({ ok: true });
  }
  const boardRoute = path.match(/^\/boards\/([\w-]+)$/);
  const summaryRoute = path.match(/^\/boards\/([\w-]+)\/summary$/);
  const runsRoute = path.match(/^\/boards\/([\w-]+)\/automation-runs$/);
  if (runsRoute && method === "GET") {
    await boardAccess(db, actor, runsRoute[1]);
    return json(
      await db.query(
        "automationRuns",
        [{ field: "boardId", value: runsRoute[1] }],
        100,
      ),
    );
  }
  if (summaryRoute && method === "GET") {
    await boardAccess(db, actor, summaryRoute[1]);
    const path = `boards/${summaryRoute[1]}/items`;
    const base = [
      { field: "archived", value: false },
      { field: "deleted", value: false },
    ];
    const totals = await db.aggregate(path, base, ["minutes", "estimate"]);
    const complete = await db.aggregate(path, [
      ...base,
      { field: "status", value: "Feito" },
    ]);
    const moving = await db.aggregate(path, [
      ...base,
      { field: "status", value: "Em andamento" },
    ]);
    const blocked = await db.aggregate(path, [
      ...base,
      { field: "status", value: "Bloqueado" },
    ]);
    return json({
      boardId: summaryRoute[1],
      count: totals.count,
      completed: complete.count,
      moving: moving.count,
      blocked: blocked.count,
      minutes: totals.minutes,
      estimate: totals.estimate,
      value: 0,
    });
  }
  const assignedRoute = path.match(/^\/boards\/([\w-]+)\/assigned$/);
  if (assignedRoute && method === "GET") {
    await boardAccess(db, actor, assignedRoute[1]);
    return json({
      items: await db.query<Item>(
        `boards/${assignedRoute[1]}/items`,
        [{ field: "owner", value: actor.uid }],
        1000,
      ),
      limit: 1000,
    });
  }
  if (boardRoute && method === "PUT")
    return json(await saveBoard(db, actor, boardRoute[1], await body(request)));
  const transferRoute = path.match(/^\/boards\/([\w-]+)\/items\/([\w-]+)\/transfer-proposal$/);
  if (transferRoute && method === "POST") {
    const board = await boardAccess(db, actor, transferRoute[1]);
    const input = z.object({ department: z.string().min(1).max(50) }).strict().parse(await body(request));
    return json(await proposeDepartmentTransfer(db, actor, board, transferRoute[2], input.department), 201);
  }
  const child = path.match(
    /^\/boards\/([\w-]+)\/(items|comments|automations|documents)\/([\w-]+)$/,
  );
  if (child && method === "PUT") {
    const board = await boardAccess(db, actor, child[1]);
    return json(
      await saveChild(
        db,
        actor,
        board,
        child[2],
        child[3],
        await body(request),
        request.headers.get("If-Match") ?? undefined,
      ),
    );
  }
  const files = path.match(
    /^\/boards\/([\w-]+)\/items\/([\w-]+)\/files(?:\/([\w-]+))?(\/complete)?$/,
  );
  if (files) {
    const fileBoard = await boardAccess(db, actor, files[1]);
    if (method === "POST") {
      const fileItem = await db.get<Item>(`boards/${files[1]}/items/${files[2]}`);
      if (!fileItem) throw new HttpError(404, "Item não encontrado.");
      itemWrite(actor, fileBoard, fileItem);
    }
    if (method === "POST" && !files[3])
      return json(
        await startUpload(db, files[1], files[2], await body(request)),
      );
    if (method === "POST" && files[4])
      return json(await completeUpload(db, files[1], files[2], files[3]));
    if (method === "GET" && files[3])
      return json(await downloadFile(db, files[1], files[2], files[3]));
  }
  const category = await categoryRoute(request, db, actor, path);
  if (category) return category;
  const formRoute = path.match(/^\/boards\/([\w-]+)\/form$/);
  if (formRoute) {
    const board = await boardAccess(db, actor, formRoute[1]);
    boardWrite(actor, board);
    if (board.accessPolicy === "mesa") throw new HttpError(403, "O financeiro não permite formulários públicos.");
    if (method === "GET" && url.searchParams.get("export") === "csv") return json({ csv: await (await formCsv(db, board)).text() });
    if (["GET", "POST", "DELETE"].includes(method)) return json(await manageForm(db, board, method, method === "POST" ? await body(request) : {}, env.APP_ORIGIN || url.origin));
  }

  if (path === "/export") {
    const boardId = url.searchParams.get("boardId");
    if (!boardId) {
      const metadataBoardId=url.searchParams.get("metadataBoardId");
      const protectedCollections:Record<string,unknown[]>={};
      if(actor.member.role === "admin") {
        if(!metadataBoardId) protectedCollections.proposals=await allRows(db,"proposals");
        protectedCollections.migrationSources=(await allRows(db,"migrationSources")).filter((r:any)=>!metadataBoardId||r.boardId===metadataBoardId);
        if(!metadataBoardId) {
          protectedCollections.migrationReports=await allRows(db,"migrationReports");
          protectedCollections.organization=await allRows(db,"organization");
          for(const kind of ["dashboardPreferences","weeklyClosures","meetingActions","handovers"])protectedCollections[kind]=await allRows(db,kind);
        }
      }
      return json({
        exportKinds: boardBackupKinds.filter(kind => (actor.member.role === "admin" || !["guestViews","financeSnapshots","meetingReviews","budgets","bankImportSettings"].includes(kind))&&(!["eventRecords","eventBadges"].includes(kind)||actor.member.role==="admin"||["Eventos","Esportes"].includes(actor.member.department??""))),
        protectedCollections,
        members: await db.list<Member>("members", 100),
        teams: await db.list("teams", 100),
        boards: (await db.list<Board>("boards", 1000)).filter((b) =>
          canAccess(b, actor.uid, actor.member.role, actor.member.teamIds) && (!metadataBoardId || b.id===metadataBoardId),
        ),
      });
    }
    const board = await boardAccess(db, actor, safeId(boardId));
    const kind = url.searchParams.get("kind") ?? "items";
    if (
      !(boardBackupKinds as readonly string[]).includes(kind)
    )
      throw new HttpError(400, "Coleção inválida.");
    if (["guestViews","financeSnapshots","meetingReviews","budgets","bankImportSettings"].includes(kind) && actor.member.role !== "admin") throw new HttpError(403,"Coleção restrita à mesa.");
    if(["eventRecords","eventBadges"].includes(kind)&&actor.member.role!=="admin"&&!["Eventos","Esportes"].includes(actor.member.department??""))throw new HttpError(403,"Fichas do evento restritas à equipe autorizada.");
    return json(
      await listPage(
        db,
        `boards/${board.id}/${kind}`,
        url.searchParams.get("pageToken") ?? "",
      ),
    );
  }
  throw new HttpError(404, "Rota não encontrada.");
}
async function allRows(db:DB,path:string) {
  const result:unknown[]=[];let token="";
  do {const page=await db.page(path,100,token);result.push(...page.items);token=page.nextPageToken ?? "";}while(token);
  return result;
}
async function listPage(db: DB, path: string, pageToken: string) {
  const d = await db.request(
    "/" +
      path +
      "?pageSize=100" +
      (pageToken ? "&pageToken=" + encodeURIComponent(pageToken) : ""),
  ); // Decode through individual document fields using a small local conversion.
  const decode = (v: any): any =>
    v.stringValue ??
    (v.integerValue !== undefined
      ? Number(v.integerValue)
      : (v.doubleValue ??
        v.booleanValue ??
        (v.arrayValue
          ? (v.arrayValue.values ?? []).map(decode)
          : v.mapValue
            ? Object.fromEntries(
                Object.entries(v.mapValue.fields ?? {}).map(([k, x]) => [
                  k,
                  decode(x),
                ]),
              )
            : null)));
  return {
    items: (d?.documents ?? []).map((v: any) =>
      Object.fromEntries(
        Object.entries(v.fields ?? {}).map(([k, x]) => [k, decode(x)]),
      ),
    ),
    nextPageToken: d?.nextPageToken ?? null,
  };
}
async function connector(
  request: Request,
  db: DB,
  actor: Actor,
  path: string,
  url: URL,
) {
  if (!actor.scopes.includes("read"))
    throw new HttpError(403, "Credencial sem permissão de leitura.");
  const tracking = await connectorTracking(request, db, actor, path);
  if (tracking) return tracking;
  if (request.method === "GET" && path === "/connector/overview") return connectorOverview(db, actor, url.searchParams.get("pageToken") ?? "");
  if (request.method === "GET" && path === "/connector/boards") {
    if (actor.boardScope === "all") {
      const page = await db.page<Board>("boards", 100, url.searchParams.get("pageToken") ?? "");
      return json({ boards: page.items.filter(board => canAccess(board, actor.uid, actor.member.role, actor.member.teamIds)), nextPageToken: page.nextPageToken });
    }
    const boards: Board[] = [];
    for (const bid of actor.boardIds) {
      try {
        boards.push(await boardAccess(db, actor, bid));
      } catch (e) {
        if (!(e instanceof HttpError) || e.status !== 403) throw e;
      }
    }
    return json({ boards });
  }
  const itemRoute = path.match(
    /^\/connector\/boards\/([\w-]+)\/items(?:\/([\w-]+))?$/,
  );
  if (itemRoute && request.method === "GET") {
    const itemBoard = await boardAccess(db, actor, itemRoute[1]);
    if (itemRoute[2]) {
      const item = await db.get<Item>(
        `boards/${itemRoute[1]}/items/${itemRoute[2]}`,
      );
      if (!item || item.deleted || item.managedRecord)
        throw new HttpError(404, "Item não encontrado.");
      return json({ ...(await presentItems(db, actor, itemBoard, [item]))[0], comments: await db.query(`boards/${itemRoute[1]}/comments`, [{field:"itemId",value:item.id}], 100), subtasks: await presentItems(db, actor, itemBoard, await db.query(`boards/${itemRoute[1]}/items`, [{field:"parentId",value:item.id}], 100)) });
    }
    const page = await db.page<Item>(
      `boards/${itemRoute[1]}/items`,
      100,
      url.searchParams.get("pageToken") ?? "",
    );
    return json({ ...page, items: await presentItems(db, actor, itemBoard, page.items.filter((i: Item) => !i.deleted && !i.archived &&
      (!url.searchParams.get("status") || i.status === url.searchParams.get("status")) &&
      (!url.searchParams.get("department") || i.department === url.searchParams.get("department")) &&
      (!url.searchParams.get("owner") || i.owner === url.searchParams.get("owner")) &&
      (!url.searchParams.get("dueBefore") || (!!i.due && i.due <= url.searchParams.get("dueBefore")!)) &&
      (!url.searchParams.get("dueAfter") || (!!i.due && i.due >= url.searchParams.get("dueAfter")!)) &&
      (url.searchParams.get("overdue") !== "true" || overdue(i))
    )) });
  }
  if (path === "/connector/proposals" && request.method === "POST") {
    if (!actor.scopes.includes("propose"))
      throw new HttpError(403, "Credencial permite apenas consultas.");
    const input = z
      .object({
        boardId: z.string(),
        itemId: z.string().optional(),
        action: z.enum(["create", "update", "comment", "rename_group", "archive"]),
        idempotencyKey: z.string().min(8).max(100),
        payload: z.record(z.string(), z.unknown()),
      })
      .parse(await body(request));
    const targetBoard = await boardAccess(db, actor, safeId(input.boardId));
    const proposalId = await digest(actor.tokenId! + input.idempotencyKey);
    const requestFingerprint = await proposalFingerprint(input);
    const prior = await db.get<Proposal>(`proposals/${proposalId}`);
    if (prior) {
      await boardAccess(db, actor, prior.boardId);
      if ((prior.requestFingerprint && prior.requestFingerprint !== requestFingerprint) || prior.boardId !== input.boardId || prior.action !== input.action || (input.itemId && prior.itemId !== input.itemId)) throw new HttpError(409, "Esta chave de idempotência já identifica outra operação. Consulte a proposta original ou use outra chave.");
      return json(presentProposal(prior, db));
    }
    if (!["create", "rename_group"].includes(input.action) && !input.itemId)
      throw new HttpError(400, "Informe o item.");
    if (input.itemId) safeId(input.itemId);
    if (input.action === "create" && input.itemId)
      throw new HttpError(
        400,
        "Uma criação não pode sobrescrever um item existente.",
      );
    const original = input.itemId
      ? await db.get<Item>(`boards/${input.boardId}/items/${input.itemId}`)
      : null;
    if (
      !["create", "rename_group"].includes(input.action) &&
      (!original || original.deleted || original.archived || original.managedRecord)
    )
      throw new HttpError(404, "Item não encontrado ou arquivado.");
    const museSchema = museInputForBoard(targetBoard);
    const payload: Record<string, unknown> =
      input.action === "archive" ? z.object({}).strict().parse(input.payload) : input.action === "rename_group" ? renameGroupInput.parse(input.payload) : input.action === "comment"
        ? z
            .object({ text: z.string().min(1).max(10000) })
            .strict()
            .parse(input.payload)
        : input.action === "create"
          ? museSchema.parse(input.payload)
          : museInputForBoard(targetBoard, true)
              .parse(input.payload);
    if (input.action === "rename_group") {
      if (input.itemId) throw new HttpError(400, "Renomeação não recebe item.");
      boardWrite(actor, targetBoard); validateGroupRename(targetBoard, payload as any);
    } else itemWrite(actor, targetBoard, original ?? { owner: String(payload.owner ?? ""), department: String(payload.department ?? targetBoard.department ?? "") });
    const transfer = !!original && isDepartmentTransfer(input.action, payload, original.department) &&
      (actor.member.role === "admin" || original.department === actor.member.department);
    if (!transfer && actor.member.role !== "admin" && payload.department !== undefined && payload.department !== actor.member.department)
      throw new HttpError(403, "A proposta deve permanecer na sua diretoria. Para passar uma demanda a outra diretoria, proponha a transferência mudando só o campo department; a diretoria de destino confirma na caixa dela.");
    if (["create", "update"].includes(input.action)) await validateProposalPayload(db, actor, targetBoard, payload, transfer);
    await rateLimit(db, actor.uid + "proposals", 30);
    const p = {
      source: "connector" as const,
      ...input,
      requestFingerprint,
      payload,
      boardName: targetBoard.name,
      itemName: input.action === "rename_group" ? String(payload.group) : original?.name ?? String(payload.name ?? ""),
      ...( ["update", "archive"].includes(input.action) && original
        ? { sourceUpdatedAt: original.updatedAt }
        : {}),
      id: proposalId,
      userId: actor.uid,
      department: String(payload.department ?? original?.department ?? targetBoard.department ?? actor.member.department ?? ""),
      itemId: input.itemId ?? "muse-" + proposalId.slice(0, 32),
      tokenId: actor.tokenId,
      credentialName: actor.credential?.name ?? "Muse",
      before: input.action === "rename_group" ? { group: payload.group, newName: payload.group } : Object.fromEntries(Object.keys(payload).map(key => [key, (original as any)?.[key] ?? null])),
      after: { ...payload, ...(payload.values ? {values:{...(original?.values ?? {}),...(payload.values as Item["values"])}} : {}) },
      state: "pending",
      createdAt: now(),
      updatedAt: now(),
    };
    try {
      await db.commit([
        { path: `proposals/${proposalId}`, data: p, create: true },
        ...await proposalNoticeWrites(db, targetBoard, p),
      ]);
    } catch (e) {
      if (e instanceof HttpError && e.status === 409) {
        const winner = await db.get<Proposal>(`proposals/${proposalId}`);
        if (!winner || (winner.requestFingerprint && winner.requestFingerprint !== requestFingerprint)) throw e;
        return json(presentProposal(winner, db));
      }
      throw e;
    }
    return json({ ...presentProposal(p as Proposal, db), ...(input.action === "create" ? { duplicateWarning: await duplicateWarning(db, targetBoard, payload) } : {}) }, 201);
  }
  const p = path.match(/^\/connector\/proposals\/([\w-]+)$/);
  if (p && request.method === "PATCH") return json(await editProposal(request, db, actor, p[1], await body(request)));
  if (p && request.method === "GET") {
    const proposal = await db.get<Proposal>(`proposals/${p[1]}`);
    if (
      !proposal ||
      !proposalVisible(actor, await boardAccess(db, actor, proposal.boardId), proposal)
    )
      throw new HttpError(404, "Proposta não encontrada.");
    await boardAccess(db, actor, proposal.boardId);
    return json({ ...presentProposal(proposal, db), ...(proposal.action === "create" && proposal.state === "pending" ? { duplicateWarning: await duplicateWarning(db, await boardAccess(db, actor, proposal.boardId), proposal.payload) } : {}) });
  }
  const operation = await connectorOperations(request, db, actor, path);
  if (operation) return operation;
  throw new HttpError(404, "Rota do conector não encontrada.");
}
export default {
  async fetch(request: Request, env: Env) {
    try {
      const url = new URL(request.url);
      if (url.hostname === "gestao.aaaclp.com" && env.APP_ORIGIN === "https://farol.aaaclp.com") {
        const target = new URL(env.APP_ORIGIN);
        target.pathname = url.pathname;
        target.search = url.search;
        return Response.redirect(target.href, 308);
      }
      if (
        !new URL(request.url).pathname.startsWith("/api/") &&
        !new URL(request.url).pathname.startsWith("/forms/") &&
        !new URL(request.url).pathname.startsWith("/guest/")
      )
        return env.ASSETS.fetch(request);
      return await route(request, env);
    } catch (e) {
      if (e instanceof z.ZodError)
        return json(
          {
            error: "Dados inválidos.",
            details: e.issues.map((i) => ({
              path: i.path,
              message: i.message,
            })),
          },
          400,
        );
      if (e instanceof HttpError) {
        const response = json({ error: e.message, ...(e.status === 429 ? { action: "Aguarde o tempo de Retry-After e aumente o intervalo entre tentativas." } : {}) }, e.status);
        if (e.status === 429 || e.status === 503) response.headers.set("Retry-After", "600");
        return response;
      }
      console.error(
        "request_failed",
        e instanceof Error ? e.name : "UnknownError",
      );
      return json(
        { error: "Não foi possível concluir a operação. Tente novamente." },
        500,
      );
    }
  },
  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runScheduled(env));
  },
};
export async function runScheduled(env: Env) {
  const db = new DB(env);
  try {
    const phase = Math.floor(Date.now() / 60000) % 8;
    if (phase === 7) { await scanRecurrences(db); return; }
    if (phase === 5) { await scanProposalExpiry(db); return; }
    if (phase === 6) { if(env.EMAIL_QUEUE) await emailCall(env,"/wake",{}); await flushPush(db); return; }
    if (phase === 4) { await tickBackup(db); return; }
    if (phase === 3) {
      await processAutomationEvent(db, 5);
      return;
    }
    if (phase === 0) {
      await flushOutbox(db);
      await flushGithubEvent(db);
      const expired = await db.query<any>(
        "rateLimits",
        [{ field: "expiresAt", op: "LESS_THAN", value: now() }],
        2,
      );
      for (const record of expired)
        if (record.id) await db.remove(`rateLimits/${record.id}`);
      return;
    }
    if (phase === 1) {
      await syncConnections(db);
      return;
    }
    await scanDeadlines(db);
  } catch (e) {
    console.error(
      "scheduled_failed",
      e instanceof Error ? e.name : "UnknownError",
    );
  }
}
