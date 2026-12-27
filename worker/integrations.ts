import { EncryptJWT, jwtDecrypt, base64url } from "jose";
import { DB, HttpError, id, now, digest, type Env } from "./db";
import { boardAccess, interactive, type Actor } from "./auth";
import { type Item, type Board, type Member, newItem } from "../shared/model";
import { saveItem, notify } from "./operations";
type Connection = {
  id: string;
  userId: string;
  provider: string;
  encrypted: string;
  connectedAt: string;
  email?: string;
  scopes?: string[];
  reconnectRequired?: boolean;
  lastCalendarSync?: string;
  calendarError?: string;
  calendarNextAttemptAt?: string | null;
  lastDriveSync?: string;
  repo?: string;
  boardId?: string;
  syncPage?: number;
  ticketBoardId?: string;
  mailPageToken?: string;
  mailAfter?: number;
  mailScanStarted?: number;
};
const config = (env: Env, provider: string) =>
  provider === "google"
    ? {
        id: env.GOOGLE_CLIENT_ID,
        secret: env.GOOGLE_CLIENT_SECRET,
        authorize: "https://accounts.google.com/o/oauth2/v2/auth",
        token: "https://oauth2.googleapis.com/token",
        scope:
          "openid email https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/drive.file",
      }
    : {
        id: env.GITHUB_CLIENT_ID,
        secret: env.GITHUB_CLIENT_SECRET,
        authorize: "https://github.com/login/oauth/authorize",
        token: "https://github.com/login/oauth/access_token",
        scope: "repo read:user",
      };
function key(env: Env) {
  if (!env.INTEGRATION_KEY)
    throw new HttpError(503, "Configure INTEGRATION_KEY no servidor.");
  const bytes = base64url.decode(env.INTEGRATION_KEY);
  if (bytes.length !== 32)
    throw new HttpError(503, "INTEGRATION_KEY deve ter 32 bytes em base64url.");
  return bytes;
}
async function seal(env: Env, tokens: any) {
  return new EncryptJWT(tokens)
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setIssuedAt()
    .encrypt(key(env));
}
async function unseal(env: Env, value: string) {
  return (await jwtDecrypt(value, key(env))).payload as any;
}
const callback = (env: Env, provider: string) =>
  `${env.APP_ORIGIN}/api/v1/integrations/${provider}/callback`;
export async function oauthStart(db: DB, actor: Actor, provider: string) {
  interactive(actor);
  if (!["google", "github"].includes(provider))
    throw new HttpError(404, "Integração desconhecida.");
  const c = config(db.env, provider);
  if (!c.id || !c.secret || !db.env.APP_ORIGIN)
    throw new HttpError(
      503,
      "Configure as credenciais OAuth e APP_ORIGIN no servidor.",
    );
  key(db.env);
  const state = id() + id();
  const codeVerifier = base64url.encode(crypto.getRandomValues(new Uint8Array(32)));
  const codeChallenge = base64url.encode(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier))));
  await db.set(`oauthStates/${await digest(state)}`, {
    userId: actor.uid,
    provider,
    email: actor.member.email.toLowerCase(),
    ...(provider === "google" ? { codeVerifier } : {}),
    expiresAt: new Date(Date.now() + 600000).toISOString(),
  });
  const url = new URL(c.authorize);
  url.search = new URLSearchParams({
    client_id: c.id,
    redirect_uri: callback(db.env, provider),
    response_type: "code",
    scope: c.scope,
    state,
    ...(provider === "google"
      ? { access_type: "offline", prompt: "consent", login_hint: actor.member.email, include_granted_scopes: "false", code_challenge: codeChallenge, code_challenge_method: "S256" }
      : {}),
  }).toString();
  return { url: url.href };
}
export async function oauthCallback(db: DB, provider: string, url: URL) {
  const state = url.searchParams.get("state") ?? "";
  const path = `oauthStates/${await digest(state)}`;
  const stored = await db.versioned<any>(path);
  if (
    !stored ||
    stored.data.provider !== provider ||
    stored.data.expiresAt < now() ||
    stored.data.used
  )
    throw new HttpError(400, "Autorização inválida ou expirada.");
  await db.commit([
    {
      path,
      data: { ...stored.data, used: true },
      updateTime: stored.updateTime,
    },
  ]);
  const code = url.searchParams.get("code");
  if (!code) throw new HttpError(400, "Autorização cancelada.");
  const c = config(db.env, provider);
  const res = await fetch(c.token, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams({
      client_id: c.id!,
      client_secret: c.secret!,
      redirect_uri: callback(db.env, provider),
      grant_type: "authorization_code",
      code,
      ...(provider === "google" ? { code_verifier: stored.data.codeVerifier } : {}),
    }),
  });
  const tokens = (await res.json()) as any;
  if (!res.ok || !tokens.access_token)
    throw new HttpError(400, "O provedor recusou a autorização.");
  let email: string | undefined;
  if (provider === "google") {
    const identity = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${tokens.access_token}` } });
    const profile = await identity.json() as any;
    const member = await db.get<Member>(`members/${stored.data.userId}`);
    if (!identity.ok || profile.email_verified !== true || !member?.active || profile.email?.toLowerCase() !== stored.data.email || member.email.toLowerCase() !== stored.data.email) {
      await fetch("https://oauth2.googleapis.com/revoke", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: tokens.refresh_token ?? tokens.access_token }) });
      throw new HttpError(403, "Conecte a mesma conta Google usada no Farol.");
    }
    email = profile.email.toLowerCase();
    const granted = String(tokens.scope ?? "").split(" ");
    if (!["calendar.events", "drive.file"].every(s => granted.includes(`https://www.googleapis.com/auth/${s}`))) throw new HttpError(400, "Autorize Agenda e Drive para concluir a conexão.");
  }
  const old = await db.get<Connection>(
    `integrations/${stored.data.userId}-${provider}`,
  );
  if (!tokens.refresh_token && old && (provider !== "google" || (old.email === email && old.scopes?.includes("https://www.googleapis.com/auth/drive.file")))) {
    const prior = await unseal(db.env, old.encrypted);
    if (prior.refresh_token) tokens.refresh_token = prior.refresh_token;
  }
  if (provider === "google" && !tokens.refresh_token) throw new HttpError(400, "Reconecte concedendo acesso offline ao Google.");
  tokens.expires_at = Date.now() + (tokens.expires_in ?? 31536000) * 1000;
  await db.set(`integrations/${stored.data.userId}-${provider}`, {
    ...old,
    id: `${stored.data.userId}-${provider}`,
    userId: stored.data.userId,
    provider,
    encrypted: await seal(db.env, tokens),
    connectedAt: now(),
    ...(provider === "google" ? { email, scopes: String(tokens.scope).split(" "), reconnectRequired: false, ticketBoardId: "" } : {}),
  });
  return Response.redirect(
    db.env.APP_ORIGIN + "/app?connected=" + provider,
    302,
  );
}
export async function providerToken(db: DB, uid: string, provider: string) {
  const path = `integrations/${uid}-${provider}`;
  const version = await db.versioned<Connection>(path);
  const stored = version?.data;
  if (!stored)
    throw new HttpError(
      400,
      "Conecte sua conta " + provider + " nas configurações.",
    );
  if (stored.reconnectRequired) throw new HttpError(401, "Reconexão necessária: conecte novamente sua conta Google.");
  let t = await unseal(db.env, stored.encrypted);
  if (provider === "google" && t.expires_at < Date.now() + 60000) {
    if (!t.refresh_token) return reconnect(db, uid);
    const c = config(db.env, provider);
    const response = await fetch(c.token, {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: c.id!,
        client_secret: c.secret!,
        grant_type: "refresh_token",
        refresh_token: t.refresh_token,
      }),
    });
    const refreshed = (await response.json()) as any;
    if (!response.ok || !refreshed.access_token) {
      if (refreshed.error === "invalid_grant" || response.status === 401) return reconnect(db, uid);
      throw new HttpError(503, "Google indisponível. Tente novamente manualmente.");
    }
    t = {
      ...t,
      ...refreshed,
      expires_at: Date.now() + refreshed.expires_in * 1000,
    };
    await db.commit([{ path, data: { ...stored, encrypted: await seal(db.env, t) }, updateTime: version!.updateTime }]);
  }
  return t.access_token as string;
}
export async function reconnect(db: DB, uid: string): Promise<never> {
  await db.patch(`integrations/${uid}-google`, { reconnectRequired: true });
  throw new HttpError(401, "Reconexão necessária: conecte novamente sua conta Google.");
}
export async function disconnectProvider(db: DB, actor: Actor, provider: string) {
  interactive(actor);
  const path = `integrations/${actor.uid}-${provider}`;
  const conn = await db.get<Connection>(path);
  if (provider === "google" && conn) {
    const tokens = await unseal(db.env, conn.encrypted);
    const res = await fetch("https://oauth2.googleapis.com/revoke", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: tokens.refresh_token ?? tokens.access_token }) });
    if (!res.ok && res.status !== 400) throw new HttpError(503, "Não foi possível revogar no Google. Tente desconectar novamente.");
  }
  await db.remove(path);
}
async function google(
  db: DB,
  uid: string,
  url: string,
  init: RequestInit = {},
) {
  const res = await fetch("https://www.googleapis.com/" + url, {
    ...init,
    headers: {
      Authorization: `Bearer ${await providerToken(db, uid, "google")}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
  const value = (await res.json()) as any;
  if (!res.ok)
    throw new HttpError(
      res.status === 429 ? 429 : 400,
      "A operação Google falhou. Confira permissões e cotas.",
    );
  return value;
}
async function github(
  db: DB,
  uid: string,
  path: string,
  init: RequestInit = {},
) {
  const res = await fetch("https://api.github.com" + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${await providerToken(db, uid, "github")}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "Gestao-interno",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
  const value = (await res.json()) as any;
  if (!res.ok)
    throw new HttpError(
      res.status === 429 ? 429 : 400,
      "A operação GitHub falhou. Confira acesso ao repositório e cotas.",
    );
  return value;
}
export async function googleActivity(db: DB, actor: Actor, email?: string) {
  if (email && !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email))
    throw new HttpError(400, "E-mail do contato inválido.");
  const [mail, calendar] = await Promise.all([
    google(
      db,
      actor.uid,
      "gmail/v1/users/me/messages?maxResults=8" +
        (email
          ? "&q=" + encodeURIComponent(`from:${email} OR to:${email}`)
          : ""),
    ),
    email
      ? Promise.resolve({ items: [] })
      : google(
          db,
          actor.uid,
          `calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(now())}&maxResults=10&singleEvents=true&orderBy=startTime`,
        ),
  ]);
  const messages = await Promise.all(
    (mail.messages ?? []).map(async (m: any) => {
      const d = await google(
        db,
        actor.uid,
        `gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From`,
      );
      const headers = d.payload?.headers ?? [];
      return {
        id: m.id,
        subject:
          headers.find((h: any) => h.name.toLowerCase() === "subject")?.value ??
          "(sem assunto)",
        from:
          headers.find((h: any) => h.name.toLowerCase() === "from")?.value ??
          "",
        snippet: d.snippet,
      };
    }),
  );
  return { messages, events: calendar.items ?? [] };
}
export async function googleSend(db: DB, actor: Actor, body: any) {
  if (
    body.confirmed !== true ||
    typeof body.to !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.to) ||
    /[\r\n]/.test(body.to) ||
    typeof body.subject !== "string" ||
    /[\r\n]/.test(body.subject) ||
    body.subject.length > 200 ||
    typeof body.body !== "string" ||
    body.body.length > 30000
  )
    throw new HttpError(400, "Mensagem inválida ou sem confirmação.");
  const subject = base64url
    .encode(new TextEncoder().encode(body.subject))
    .replaceAll("-", "+")
    .replaceAll("_", "/");
  const raw = `To: ${body.to}\r\nSubject: =?UTF-8?B?${subject.padEnd(Math.ceil(subject.length / 4) * 4, "=")}?=\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n${body.body}`;
  return google(db, actor.uid, "gmail/v1/users/me/messages/send", {
    method: "POST",
    body: JSON.stringify({
      raw: base64url.encode(new TextEncoder().encode(raw)),
    }),
  });
}
export async function googleEvent(db: DB, actor: Actor, body: any) {
  if (
    !body.summary ||
    String(body.summary).length > 240 ||
    !Number.isFinite(Date.parse(body.start)) ||
    !Number.isFinite(Date.parse(body.end)) ||
    Date.parse(body.end) <= Date.parse(body.start)
  )
    throw new HttpError(400, "Preencha título e um intervalo válido.");
  return google(db, actor.uid, "calendar/v3/calendars/primary/events", {
    method: "POST",
    body: JSON.stringify({
      summary: body.summary,
      description: String(body.description ?? "").slice(0, 20000),
      start: { dateTime: body.start, timeZone: "America/Sao_Paulo" },
      end: { dateTime: body.end, timeZone: "America/Sao_Paulo" },
    }),
  });
}
export async function githubSync(
  db: DB,
  actor: Actor,
  repo: string,
  boardId: string,
) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo))
    throw new HttpError(400, "Use organizacao/repositorio.");
  const board = await boardAccess(db, actor, boardId);
  if (board.module !== "dev")
    throw new HttpError(400, "Selecione um quadro de desenvolvimento.");
  const path = `integrations/${actor.uid}-github`;
  const conn = await db.get<Connection>(path);
  if (!conn) throw new HttpError(400, "Conecte o GitHub primeiro.");
  const mapping = {
    ...conn,
    repo,
    boardId,
    syncPage:
      conn.repo === repo && conn.boardId === boardId ? (conn.syncPage ?? 1) : 1,
  };
  const repositoryPath = `githubRepositories/${await digest(repo.toLowerCase())}`;
  const existing = await db.get<{ userId: string; boardId: string }>(
    repositoryPath,
  );
  if (existing && existing.userId !== actor.uid)
    throw new HttpError(
      409,
      "Este repositório já está associado por outro membro.",
    );
  await db.set(path, mapping);
  await db.set(repositoryPath, { userId: actor.uid, boardId, repo });
  return syncRepo(db, actor, mapping, board);
}
async function syncRepo(
  db: DB,
  actor: Actor,
  connection: Connection,
  board: Board,
) {
  if (board.readOnly) throw new HttpError(403, "Quadro arquivado em modo de leitura.");
  let count = 0;
  const page = connection.syncPage ?? 1;
  const issues = (await github(
    db,
    actor.uid,
    `/repos/${connection.repo}/issues?state=all&per_page=5&page=${page}&sort=created&direction=asc`,
  )) as any[];
  for (const issue of issues) {
    const itemId = `github-${await digest(connection.repo!)}-${issue.number}`;
    if (await db.get(`outbox/github-${board.id}-${itemId}`)) continue;
    const prior = await db.get<Item>(`boards/${board.id}/items/${itemId}`);
    const item: Item = {
      ...newItem(board.id, issue.title, board.groups[0]),
      ...prior,
      id: itemId,
      name: issue.title,
      description: (issue.body ?? "").slice(0, 20000),
      kind: issue.pull_request
        ? "Pull request"
        : issue.labels?.some((l: any) => l.name === "bug")
          ? "Bug"
          : "Tarefa",
      githubUrl: issue.html_url,
      githubNumber: issue.number,
      status:
        issue.state === "closed"
          ? "Feito"
          : prior?.status === "Feito"
            ? "Não iniciado"
            : (prior?.status ?? "Não iniciado"),
      updatedAt: now(),
    };
    if (
      prior?.name !== item.name ||
      prior?.description !== item.description ||
      prior?.status !== item.status
    ) {
      await db.set(`boards/${board.id}/items/${itemId}`, item);
      count++;
    }
  }
  const nextPage = issues.length === 5 ? page + 1 : 1;
  await db.set(`integrations/${connection.id}`, {
    ...connection,
    syncPage: nextPage,
    lastSyncAt: now(),
  });
  return { count, scanned: issues.length, nextPage, hasMore: nextPage > 1 };
}
export async function integrationStatus(db: DB, uid: string) {
  const all = await db.query<Connection>(
    "integrations",
    [{ field: "userId", value: uid }],
    10,
  );
  return Object.fromEntries(
    all.map((c) => [
      c.provider,
      {
        connected: !c.reconnectRequired,
        reconnectRequired: !!c.reconnectRequired,
        email: c.email,
          calendar: { connected: !c.reconnectRequired && !!c.scopes?.includes("https://www.googleapis.com/auth/calendar.events"), lastSync: c.lastCalendarSync ?? null,
            error: c.calendarError || null, nextAttemptAt: c.calendarNextAttemptAt ?? null },
        drive: { connected: !c.reconnectRequired && !!c.scopes?.includes("https://www.googleapis.com/auth/drive.file"), lastSync: c.lastDriveSync ?? null },
        connectedAt: c.connectedAt,
        repo: c.repo,
        boardId: c.boardId,
        ticketBoardId: c.ticketBoardId,
      },
    ]),
  );
}
export async function flushOutbox(db: DB) {
  const jobs = await db.list<any>("outbox", 2);
  for (const job of jobs) {
    try {
      const conn = await db.get<Connection>(
        `integrations/${job.userId}-github`,
      );
      const member = await db.get<Member>(`members/${job.userId}`);
      if (!conn?.repo || !member?.active) throw Error("Conexão indisponível");
      const actor: Actor = {
        uid: member.id,
        member,
        connector: false,
        boardIds: [],
        scopes: [],
      };
      await boardAccess(db, actor, job.boardId);
      const item = await db.get<Item>(
        `boards/${job.boardId}/items/${job.itemId}`,
      );
      if (!item?.githubNumber) throw Error("Issue indisponível");
      await github(
        db,
        job.userId,
        `/repos/${conn.repo}/issues/${item.githubNumber}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            title: item.name,
            body: item.description,
            state: job.state,
          }),
        },
      );
      await db.remove(`outbox/${job.id}`);
    } catch {
      if (job.attempts >= 4) {
        await db.set(`integrationFailures/${job.id}`, {
          ...job,
          failedAt: now(),
        });
        await db.remove(`outbox/${job.id}`);
        await notify(
          db,
          job.userId,
          job.boardId,
          "Falha ao sincronizar uma alteração com o GitHub. Reconecte e tente novamente.",
        );
      } else
        await db.set(`outbox/${job.id}`, {
          ...job,
          attempts: job.attempts + 1,
        });
    }
  }
}
export async function syncConnections(db: DB) {
  const cursor = await db.get<any>("scheduler/integrations");
  const page = await db.page<Connection>(
    "integrations",
    1,
    cursor?.pageToken ?? "",
  );
  for (const c of page.items.filter(
    (c) =>
      (c.provider === "github" && c.repo && c.boardId) ||
      (c.provider === "google" && c.ticketBoardId),
  )) {
    const member = await db.get<Member>(`members/${c.userId}`);
    if (!member?.active) continue;
    const actor: Actor = {
      uid: member.id,
      member,
      connector: false,
      scopes: [],
      boardIds: [],
    };
    try {
      if (c.provider === "github") {
        const board = await boardAccess(db, actor, c.boardId!);
        await syncRepo(db, actor, c, board);
      } else await syncMailbox(db, actor, c);
    } catch {
      await notify(
        db,
        member.id,
        c.boardId ?? c.ticketBoardId!,
        "A sincronização externa falhou. Verifique a conexão nas configurações.",
      );
    }
  }
  await db.set("scheduler/integrations", { pageToken: page.nextPageToken });
}
export async function configureMailbox(db: DB, actor: Actor, boardId: string) {
  const board = await boardAccess(db, actor, boardId);
  if (board.module !== "service")
    throw new HttpError(400, "Selecione um quadro de atendimento.");
  const path = `integrations/${actor.uid}-google`;
  const conn = await db.get<Connection>(path);
  if (!conn) throw new HttpError(400, "Conecte o Google primeiro.");
  const updated = {
    ...conn,
    ticketBoardId: boardId,
    mailAfter:
      conn.ticketBoardId === boardId
        ? (conn.mailAfter ?? Math.floor(Date.now() / 1000))
        : Math.floor(Date.now() / 1000),
    mailPageToken: "",
    mailScanStarted: Math.floor(Date.now() / 1000),
  };
  await db.set(path, updated);
  return { ok: true, from: new Date(updated.mailAfter * 1000).toISOString() };
}
async function syncMailbox(db: DB, actor: Actor, connection: Connection) {
  const board = await boardAccess(db, actor, connection.ticketBoardId!);
  if (board.readOnly) throw new HttpError(403, "Quadro arquivado em modo de leitura.");
  const started = connection.mailScanStarted ?? Math.floor(Date.now() / 1000);
  const query = new URLSearchParams({
    maxResults: "5",
    q: `in:inbox after:${connection.mailAfter ?? started}`,
    ...(connection.mailPageToken
      ? { pageToken: connection.mailPageToken }
      : {}),
  });
  const list = await google(
    db,
    actor.uid,
    "gmail/v1/users/me/messages?" + query,
  );
  for (const message of list.messages ?? []) {
    const itemId = "gmail-" + (await digest(connection.id + "-" + message.id));
    if (await db.get(`boards/${board.id}/items/${itemId}`)) continue;
    const mail = await google(
      db,
      actor.uid,
      `gmail/v1/users/me/messages/${message.id}?format=full`,
    );
    const headers = mail.payload?.headers ?? [];
    const get = (name: string) =>
      headers.find((h: any) => h.name.toLowerCase() === name)?.value ?? "";
    function plain(part: any): string {
      if (part.mimeType === "text/plain" && part.body?.data)
        return new TextDecoder().decode(base64url.decode(part.body.data));
      return (part.parts ?? []).map(plain).filter(Boolean).join("\n");
    }
    const item = {
      ...newItem(
        board.id,
        String(get("subject") || "Solicitação por e-mail").slice(0, 240),
        board.groups[0],
      ),
      id: itemId,
      description:
        `De: ${get("from")}\n\n${plain(mail.payload) || mail.snippet || ""}`.slice(
          0,
          20000,
        ),
      slaHours: 24,
      createdAt: new Date(
        Number(mail.internalDate) || Date.now(),
      ).toISOString(),
      values: { email: get("from"), gmailThread: String(mail.threadId ?? "") },
    };
    await db.set(`boards/${board.id}/items/${itemId}`, item);
  }
  const current = await db.get<Connection>(`integrations/${connection.id}`);
  await db.set(`integrations/${connection.id}`, {
    ...current,
    mailPageToken: list.nextPageToken ?? "",
    mailAfter: list.nextPageToken ? connection.mailAfter : started,
    mailScanStarted: list.nextPageToken
      ? started
      : Math.floor(Date.now() / 1000),
  });
  return { count: list.messages?.length ?? 0, hasMore: !!list.nextPageToken };
}
export async function syncMailboxNow(db: DB, actor: Actor) {
  const c = await db.get<Connection>(`integrations/${actor.uid}-google`);
  if (!c?.ticketBoardId)
    throw new HttpError(400, "Configure o quadro de entrada primeiro.");
  return syncMailbox(db, actor, c);
}
export async function githubWebhook(request: Request, db: DB) {
  if (!db.env.GITHUB_WEBHOOK_SECRET)
    throw new HttpError(503, "Webhook não configurado.");
  const signature = request.headers.get("X-Hub-Signature-256") ?? "";
  if (!/^sha256=[a-f0-9]{64}$/.test(signature))
    throw new HttpError(401, "Assinatura inválida.");
  const raw = await request.text();
  if (raw.length > 500000) throw new HttpError(413, "Evento muito grande.");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(db.env.GITHUB_WEBHOOK_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const bytes = Uint8Array.from(signature.slice(7).match(/../g)!, (v) =>
    parseInt(v, 16),
  );
  if (
    !(await crypto.subtle.verify(
      "HMAC",
      key,
      bytes,
      new TextEncoder().encode(raw),
    ))
  )
    throw new HttpError(401, "Assinatura inválida.");
  const kind = request.headers.get("X-GitHub-Event");
  if (!["issues", "pull_request"].includes(kind ?? ""))
    return { accepted: true, ignored: true };
  const payload = JSON.parse(raw);
  const repo = String(payload.repository?.full_name ?? "");
  const mapping = await db.get<any>(
    `githubRepositories/${await digest(repo.toLowerCase())}`,
  );
  if (!mapping) return { accepted: true, ignored: true };
  const issue = payload.issue ?? payload.pull_request;
  if (!issue?.number) return { accepted: true, ignored: true };
  const delivery =
    request.headers.get("X-GitHub-Delivery") ?? (await digest(raw));
  if (!/^[\w-]{1,180}$/.test(delivery))
    throw new HttpError(400, "Evento inválido.");
  if (await db.get(`githubDeliveries/${delivery}`))
    return { accepted: true, duplicate: true };
  await db.commit([
    {
      path: `githubDeliveries/${delivery}`,
      data: { id: delivery, createdAt: now() },
      create: true,
    },
    {
      path: `githubEvents/${delivery}`,
      data: {
        id: delivery,
        ...mapping,
        title: String(issue.title ?? "").slice(0, 240),
        description: String(issue.body ?? "").slice(0, 20000),
        number: issue.number,
        state: issue.state,
        url: issue.html_url,
        kind: kind === "pull_request" ? "Pull request" : "Tarefa",
        createdAt: now(),
      },
      create: true,
    },
  ]);
  return { accepted: true };
}
export async function flushGithubEvent(db: DB) {
  const events = await db.list<any>("githubEvents", 1);
  for (const event of events) {
    const m = await db.get<Member>(`members/${event.userId}`);
    if (!m?.active) {
      await db.remove(`githubEvents/${event.id}`);
      continue;
    }
    const actor: Actor = {
      uid: m.id,
      member: m,
      connector: false,
      boardIds: [],
      scopes: [],
    };
    const connection = await db.get<Connection>(`integrations/${m.id}-github`);
    if (
      !connection ||
      connection.repo !== event.repo ||
      connection.boardId !== event.boardId
    ) {
      await db.remove(`githubEvents/${event.id}`);
      continue;
    }
    const board = await boardAccess(db, actor, event.boardId);
    if (board.readOnly) { await db.remove(`githubEvents/${event.id}`); continue; }
    const itemId = `github-${await digest(event.repo)}-${event.number}`;
    if (await db.get(`outbox/github-${board.id}-${itemId}`)) continue;
    const prior = await db.get<Item>(`boards/${board.id}/items/${itemId}`);
    await db.set(`boards/${board.id}/items/${itemId}`, {
      ...newItem(board.id, event.title, board.groups[0]),
      ...prior,
      id: itemId,
      name: event.title,
      description: event.description,
      githubNumber: event.number,
      githubUrl: event.url,
      kind: event.kind,
      status:
        event.state === "closed"
          ? "Feito"
          : prior?.status === "Feito"
            ? "Não iniciado"
            : (prior?.status ?? "Não iniciado"),
      updatedAt: now(),
    });
    await db.remove(`githubEvents/${event.id}`);
  }
}
