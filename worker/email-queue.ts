import { canAccess, type Member, type Board } from "../shared/model";
import { defaultEmailPreferences, emailCategories, type EmailPreferences } from "../shared/email";
import { type EmailEvent, emailEnabled } from "./email";
import { type Env } from "./db";

const WINDOW = 15 * 60000;
type Batch = { id: string; target: string; category: EmailEvent["category"]; events: EmailEvent[]; next: number; attempts: number; firstAttempt?: number; frozen?: string; held?: boolean };
const DEFAULT_REPLY_TO = "contato.aaaclp@gmail.com";
const fallbackText = (v: unknown) => {
  const s = typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim();
  return s || "a definir";
};
const escapeAttr = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const escape = (v: unknown) => escapeAttr(fallbackText(v));
const formatDue = (v?: string) => {
  const raw = fallbackText(v);
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : raw;
};
export function emailTemplate(events: EmailEvent[], origin: string, replyTo = DEFAULT_REPLY_TO) {
  const category = emailCategories[events[0].category];
  const baseOrigin = origin.replace(/\/+$/, "");
  const logoUrl = `${baseOrigin}/brand/aaaclp-brasao.png`;
  const reply = fallbackText(replyTo);
  const lines = events.map(e => ({
    boardName: fallbackText(e.board?.name),
    name: fallbackText(e.name),
    due: formatDue(e.due),
    responsiblePerson: fallbackText(e.responsiblePerson),
    summary: e.summary?.trim() ? e.summary.trim() : "",
    url: e.category === "weekly" ? baseOrigin : `${baseOrigin}/?${new URLSearchParams({ board: e.board.id, ...(e.itemId ? { item: e.itemId } : {}) })}`,
    actionLabel: e.category === "weekly" ? "Abrir o Farol" : e.itemId ? "Abrir item no Farol" : "Abrir no Farol",
  }));
  const countLabel = lines.length === 1 ? "1 item neste aviso" : `${lines.length} itens agrupados neste aviso`;
  const subject = lines.length === 1 ? `Farol · ${category}` : `Farol · ${category} (${lines.length})`;
  const intro = lines.length === 1
    ? "Confira o registro atualizado no Farol."
    : `Reunimos os ${lines.length} registros deste período em uma única mensagem.`;
  const optOut = `Para desligar avisos de "${category}", acesse Configurações → Notificações por e-mail no Farol e desmarque essa opção.`;
  const textItems = lines.map(e => [
    `Item: ${e.name}`,
    `Quadro: ${e.boardName}`,
    `Prazo: ${e.due}`,
    `Responsável: ${e.responsiblePerson}`,
    ...(e.summary ? [`Resumo:\n${e.summary}`] : []),
    `${e.actionLabel}: ${e.url}`,
  ].join("\n"));
  const text = [
    "Farol · AAA XXVI DE NOVEMBRO",
    category,
    countLabel,
    "",
    "------------------------------------------------------------",
    textItems.join("\n------------------------------------------------------------\n"),
    "------------------------------------------------------------",
    "",
    "Farol · AAA XXVI DE NOVEMBRO",
    optOut,
    `As respostas a este e-mail vão para ${reply}.`,
  ].join("\n");
  const cardsHtml = lines.map((e, index) => `
    ${index > 0 ? '<tr><td style="height:16px;font-size:0;line-height:0;">&nbsp;</td></tr>' : ""}
    <tr>
      <td>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;border:1px solid #E2DDD1;border-radius:4px;background-color:#FFFFFF;">
          <tr>
            <td style="padding:14px 18px;background-color:#FAF8F3;border-bottom:1px solid #E2DDD1;">
              <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.35;font-weight:700;color:#071C30;word-break:break-word;">${escape(e.name)}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 18px 18px 18px;">
              ${e.summary ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;margin-bottom:14px;"><tr><td bgcolor="#F5EEDD" style="background-color:#F5EEDD;border-left:3px solid #28D7D1;padding:12px 14px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.55;color:#071C30;white-space:pre-wrap;word-break:break-word;">${escape(e.summary)}</td></tr></table>` : ""}
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;">
                <tr>
                  <td valign="top" width="112" style="padding:6px 12px 6px 0;border-bottom:1px solid #EFECE4;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.4;font-weight:700;color:#4A5B6C;text-transform:uppercase;letter-spacing:0.04em;">Quadro</td>
                  <td valign="top" style="padding:6px 0;border-bottom:1px solid #EFECE4;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.45;color:#071C30;word-break:break-word;">${escape(e.boardName)}</td>
                </tr>
                <tr>
                  <td valign="top" width="112" style="padding:6px 12px 6px 0;border-bottom:1px solid #EFECE4;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.4;font-weight:700;color:#4A5B6C;text-transform:uppercase;letter-spacing:0.04em;">Prazo</td>
                  <td valign="top" style="padding:6px 0;border-bottom:1px solid #EFECE4;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.45;color:#071C30;">${escape(e.due)}</td>
                </tr>
                <tr>
                  <td valign="top" width="112" style="padding:6px 12px 6px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.4;font-weight:700;color:#4A5B6C;text-transform:uppercase;letter-spacing:0.04em;">Responsável</td>
                  <td valign="top" style="padding:6px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.45;color:#071C30;word-break:break-word;">${escape(e.responsiblePerson)}</td>
                </tr>
              </table>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;margin-top:16px;">
                <tr>
                  <td bgcolor="#071C30" style="background-color:#071C30;border-radius:4px;border-bottom:2px solid #28D7D1;">
                    <a href="${escapeAttr(e.url)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:10px 18px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.2;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:4px;">${escape(e.actionLabel)}</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>`).join("");
  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>${escapeAttr(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F5EEDD;color:#071C30;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${escapeAttr(`AAA XXVI DE NOVEMBRO · ${category} — ${countLabel}.`)}</div>
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#F5EEDD" style="border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;background-color:#F5EEDD;">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;width:100%;max-width:600px;background-color:#FFFFFF;border:1px solid #DDD6C5;border-radius:6px;overflow:hidden;">
          <tr>
            <td bgcolor="#071C30" style="height:4px;background-color:#071C30;font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:20px 24px;background-color:#FFFFFF;border-bottom:2px solid #28D7D1;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;">
                <tr>
                  <td width="48" valign="middle" style="padding-right:14px;">
                    <img src="${escapeAttr(logoUrl)}" alt="Brasão da AAA XXVI DE NOVEMBRO" width="48" height="48" style="display:block;width:48px;height:48px;border:0;outline:none;text-decoration:none;border-radius:4px;font-family:Arial,Helvetica,sans-serif;font-size:10px;line-height:1.2;color:#071C30;">
                  </td>
                  <td valign="middle">
                    <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.3;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#071C30;">AAA XXVI DE NOVEMBRO</div>
                    <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.4;color:#4A5B6C;padding-top:2px;">Farol · Notificação interna</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 24px 8px 24px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                <tr>
                  <td style="border-left:3px solid #28D7D1;padding-left:10px;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.3;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#071C30;">${escape(countLabel)}</td>
                </tr>
              </table>
              <h1 style="margin:12px 0 6px 0;font-family:Arial,Helvetica,sans-serif;font-size:22px;line-height:1.25;font-weight:700;color:#071C30;">${escape(category)}</h1>
              <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#4A5B6C;">${escape(intro)}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 24px 24px 24px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;">
                ${cardsHtml}
              </table>
            </td>
          </tr>
          <tr>
            <td bgcolor="#FAF8F3" style="padding:20px 24px;background-color:#FAF8F3;border-top:1px solid #E2DDD1;">
              <p style="margin:0 0 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.4;font-weight:700;color:#071C30;">Farol · AAA XXVI DE NOVEMBRO</p>
              <p style="margin:0 0 6px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.55;color:#4A5B6C;">${escape(optOut)}</p>
              <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.55;color:#4A5B6C;">As respostas a este e-mail vão para <a href="mailto:${escapeAttr(reply)}" style="color:#071C30;font-weight:700;text-decoration:underline;">${escape(reply)}</a>.</p>
            </td>
          </tr>
        </table>
        <!--[if mso]></td></tr></table><![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>`;
  return { subject, text, html };
}

// One SQLite-backed Durable Object serializes reservations and network attempts.
// The storage API is injected so queue recovery can also be tested without a network.
export class EmailQueue {
  constructor(private state: DurableObjectState, private env: Env) {}
  private get storage() { return this.state.storage; }
  async fetch(request: Request) {
    return this.state.blockConcurrencyWhile(async () => {
      const data = await request.json() as any;
      const path = new URL(request.url).pathname;
      if (path === "/observe") {
        for (const entry of data.members ?? []) {
          const member = entry.member;
          const version = await this.storage.get<string>(`version/members/${member.id}`) ?? "";
          if (entry.version >= version) {
            await this.storage.put({ [`member/${member.email}`]: member, [`entity/members/${member.id}`]:member, [`version/members/${member.id}`]: entry.version });
          }
        }
        for (const write of data.writes ?? []) {
          const version = await this.storage.get<string>(`version/${write.path}`) ?? "";
          if (write.version >= version) {
            await this.storage.put(`entity/${write.path}`, write.remove ? null : write.data);
            if (write.path.startsWith("members/") && write.data?.email) await this.storage.put(`member/${write.data.email}`, write.data);
            await this.storage.put(`version/${write.path}`, write.version);
          }
          await this.release(write.path, data.token);
        }
      } else if (path === "/lock") {
        for (const path of data.paths) {
          const tokens = await this.storage.get<string[]>(`lock/${path}`) ?? [];
          await this.storage.put(`lock/${path}`, [...new Set([...tokens, data.token])]);
        }
      } else if (path === "/release") {
        for (const path of data.paths) await this.release(path, data.token);
      } else if (path === "/locks") {
        return Response.json([...(await this.storage.list<string[]>({prefix:"lock/"}))].map(([key,tokens])=>({path:key.slice(5),tokens})));
      } else if (path === "/reconcile") {
        for (const write of data.writes) {
          const version = await this.storage.get<string>(`version/${write.path}`) ?? "";
          if (write.version >= version) {
            await this.storage.put({[`entity/${write.path}`]:write.data,[`version/${write.path}`]:write.version});
            if(write.path.startsWith("members/") && write.data?.email) await this.storage.put(`member/${write.data.email}`,write.data);
          }
        }
        for (const lock of data.locks) for(const token of lock.tokens) await this.release(lock.path,token);
      } else if (path === "/retry") {
        const batch = await this.storage.get<Batch>(`batch/${data.batchId}`);
        if(!batch?.held || !data.confirmedNotDelivered) return new Response(null,{status:409});
        batch.held=false;batch.firstAttempt=undefined;batch.next=Date.now();
        await this.storage.put(`batch/${batch.id}`,batch);
        await this.storage.delete(`held/${batch.id}`);
      } else if (path === "/enqueue") {
        await this.enqueue(data.event);
      } else if (path === "/preferences") {
        await this.storage.put(`prefs/${data.member.email}`, data.preferences);
      } else if (path === "/test") {
        const member: Member = data.member;
        if (member.role !== "admin" || !member.active) return new Response(null, { status: 403 });
        await this.storage.put(`member/${member.email}`, member);
        const board = { id: "email-test", name: "Teste de e-mail", accessPolicy: "mesa", memberIds: [], teamIds: [] } as unknown as Board;
        await this.enqueue({ id: `test-${data.operationId}`, category: "weekly", target: member.email, board, name: "Teste de e-mail do Farol", createdAt: new Date().toISOString() }, true);
      } else if (path === "/settings") {
        const preferences = await this.storage.get<EmailPreferences>(`prefs/${data.member.email}`) ?? defaultEmailPreferences;
        const held = data.member.role === "admin" ? (await this.storage.list({ prefix: "held/" })).size + (await this.storage.list({prefix:"lock/"})).size : undefined;
        return Response.json({ preferences, ...(held !== undefined ? { needsReview: held } : {}) });
      } else if (path !== "/wake") return new Response(null, { status: 404 });
      await this.schedule();
      return Response.json({ ok: true });
    });
  }
  private async release(path: string, token: string) {
    const tokens = (await this.storage.get<string[]>(`lock/${path}`) ?? []).filter(t => t !== token);
    if (tokens.length) await this.storage.put(`lock/${path}`, tokens);
    else await this.storage.delete(`lock/${path}`);
  }
  private async enqueue(event: EmailEvent, test = false) {
    if (await this.storage.get(`seen/${event.id}`)) return;
    const group = `${event.target}/${test ? "test" : event.category}`;
    const key = await this.storage.get<string>(`open/${group}`);
    let batch = key ? await this.storage.get<Batch>(`batch/${key}`) : undefined;
    if (!batch || batch.frozen || batch.held || batch.events.length >= 50) {
      batch = { id: crypto.randomUUID(), target: event.target, category: event.category, events: [], attempts: 0, next: Date.now() + (test ? 0 : WINDOW) };
      await this.storage.put(`open/${group}`, batch.id);
      if (test) await this.storage.put(`test/${batch.id}`, true);
    }
    batch.events.push(event);
    // All writes complete together before the acknowledgement is returned.
    await this.storage.put({ [`batch/${batch.id}`]: batch, [`seen/${event.id}`]: "queued" });
  }
  private async schedule() {
    if (!emailEnabled(this.env)) return;
    const batches = await this.storage.list<Batch>({ prefix: "batch/" });
    const due = [...batches.values()].filter(b => !b.held).map(b => b.next);
    if (due.length) await this.storage.setAlarm(Math.max(Date.now() + 1000, Math.min(...due)));
  }
  async alarm() {
    return this.state.blockConcurrencyWhile(async () => {
      // Rearm first: an exception or runtime termination must not strand the queue.
      await this.storage.setAlarm(Date.now() + 60000);
      if (!emailEnabled(this.env)) { await this.storage.deleteAlarm(); return; }
      const batches = await this.storage.list<Batch>({ prefix: "batch/" });
      const batch = [...batches.values()].filter(b => !b.held && b.next <= Date.now()).sort((a,b) => a.next-b.next)[0];
      if (batch) await this.deliver(batch);
      await this.storage.deleteAlarm();
      await this.schedule();
    });
  }
  private async finish(batch: Batch, state: string, status?: number) {
    await this.storage.put(`log/${batch.id}`, { state, status: status ?? null, attempts: batch.attempts, count: batch.events.length, at: new Date().toISOString() });
    // Logs contain metadata only. Keep deduplication markers across redeploys.
    await this.storage.delete([`batch/${batch.id}`, `test/${batch.id}`]);
  }
  private async hold(batch: Batch, reason: string) {
    batch.held = true;
    await this.storage.put({ [`batch/${batch.id}`]: batch, [`held/${batch.id}`]: { reason, at: new Date().toISOString() } });
    console.error("email_requires_review", batch.id, reason);
  }
  private async deliver(batch: Batch) {
    const time = Date.now();
    let member = await this.storage.get<Member>(`member/${batch.target}`);
    if (!member) { batch.next = time + 3600000; await this.storage.put(`batch/${batch.id}`, batch); return; }
    const currentMember = await this.storage.get<Member | null>(`entity/members/${member.id}`);
    if (currentMember !== undefined) {
      if (!currentMember || currentMember.email !== batch.target) { await this.finish(batch, "suppressed"); return; }
      member = currentMember;
    }
    const previousLog = await this.storage.get<{state:string}>(`log/${batch.id}`);
    if (previousLog?.state === "sent") { await this.finish(batch, "sent"); return; }
    if (await this.storage.get(`lock/members/${member.id}`)) { batch.next = time + 60000; await this.storage.put(`batch/${batch.id}`, batch); return; }
    const test = await this.storage.get(`test/${batch.id}`);
    const prefs = await this.storage.get<EmailPreferences>(`prefs/${batch.target}`) ?? defaultEmailPreferences;
    const allowed: EmailEvent[] = [];
    for (const event of batch.events) {
      if (event.proposalId) {
        if (await this.storage.get(`lock/proposals/${event.proposalId}`)) { batch.next = time + 60000; await this.storage.put(`batch/${batch.id}`, batch); return; }
        const proposal = await this.storage.get<{state:string} | null>(`entity/proposals/${event.proposalId}`);
        if (proposal !== undefined && proposal?.state !== "pending") continue;
      }
      if (await this.storage.get(`lock/boards/${event.board.id}`)) { batch.next = time + 60000; await this.storage.put(`batch/${batch.id}`, batch); return; }
      const observed = await this.storage.get<Board | null>(`entity/boards/${event.board.id}`);
      const board = observed === undefined ? event.board : observed;
      const financial = board && (board.id === "marine-2027-financeiro" || board.name?.trim().toUpperCase() === "FINANCEIRO");
      if (member.active && board && !board.archived && canAccess(board, member.id, member.role, member.teamIds) &&
          (!financial || member.role === "admin") && (test || prefs[event.category]) &&
          (event.category !== "weekly" || member.role === "admin") &&
          (member.role === "admin" || !board.department || board.department === member.department) &&
          (event.category !== "meeting" || member.department === board.department)) allowed.push(event);
    }
    if (!allowed.length) {
      if (batch.firstAttempt) { await this.hold(batch, "Permissão ou preferência mudou após tentativa; conferir entrega no Resend."); return; }
      await this.finish(batch, "suppressed"); return;
    }
    if (batch.firstAttempt && time - batch.firstAttempt >= 23 * 3600000) {
      await this.hold(batch, "Entrega incerta; janela segura da chave Resend encerrada. Confira no provedor antes de qualquer reenvio."); return;
    }
    const group = `${batch.target}/${batch.category}`;
    const last = await this.storage.get<number>(`last/${group}`) ?? 0;
    if (!batch.firstAttempt && time < last + WINDOW) { batch.next = last + WINDOW; await this.storage.put(`batch/${batch.id}`, batch); return; }
    const day = new Date(time).toISOString().slice(0,10), month = day.slice(0,7);
    const daily = await this.storage.get<number>(`day/${day}`) ?? 0;
    const monthly = await this.storage.get<number>(`month/${month}`) ?? 0;
    if (daily >= 100 || monthly >= 3000) {
      batch.next = daily >= 100 ? Date.parse(day) + 86400000 : Date.UTC(Number(day.slice(0,4)), Number(day.slice(5,7)), 1);
      await this.storage.put(`batch/${batch.id}`, batch); return;
    }
    // Freeze the complete payload for Resend's idempotency semantics.
    if (!batch.frozen) {
      batch.events = allowed;
      batch.frozen = JSON.stringify({ from: this.env.EMAIL_FROM, to: [member.email], reply_to: this.env.EMAIL_REPLY_TO, ...emailTemplate(allowed, this.env.APP_ORIGIN, this.env.EMAIL_REPLY_TO) });
    }
    if (allowed.length !== batch.events.length && batch.firstAttempt) { await this.hold(batch, "Permissões mudaram durante retry."); return; }
    const previouslyAttempted = batch.firstAttempt !== undefined;
    batch.firstAttempt ??= time;
    batch.attempts++;
    batch.next = time + Math.min(3600000, 60000 * 2 ** Math.min(batch.attempts, 6));
    await this.storage.put({ [`batch/${batch.id}`]: batch, [`day/${day}`]: daily + 1, [`month/${month}`]: monthly + 1, [`last/${group}`]: time });
    try {
      const response = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${this.env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": `farol-${batch.id}` }, body: batch.frozen, signal: AbortSignal.timeout(10000) });
      if (response.ok) { await response.body?.cancel(); await this.finish(batch, "sent", response.status); return; }
      const error = await response.json().catch(() => ({})) as { name?: string };
      await this.storage.put(`log/${batch.id}`, { state: "retry", status: response.status, attempts: batch.attempts, at: new Date().toISOString() });
      if (error.name === "daily_quota_exceeded" || error.name === "monthly_quota_exceeded") {
        // Explicit rejection means no ambiguous delivery; a fresh attempt can safely wait.
        if (!previouslyAttempted) batch.firstAttempt = undefined;
        batch.next = error.name === "daily_quota_exceeded" ? Date.parse(day) + 86400000 : Date.UTC(Number(day.slice(0,4)), Number(day.slice(5,7)), 1);
      } else if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        await this.hold(batch, `Resend recusou a configuração ou o envio (HTTP ${response.status}).`); return;
      }
    } catch {
      await this.storage.put(`log/${batch.id}`, { state: "retry", attempts: batch.attempts, at: new Date().toISOString() });
    }
    await this.storage.put(`batch/${batch.id}`, batch);
  }
}
