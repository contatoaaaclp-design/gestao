import { canAccess, type Member, type Board } from "../shared/model";
import { defaultEmailPreferences, emailCategories, type EmailPreferences } from "../shared/email";
import { type EmailEvent, emailEnabled } from "./email";
import { type Env } from "./db";

const WINDOW = 15 * 60000;
type Batch = { id: string; target: string; category: EmailEvent["category"]; events: EmailEvent[]; next: number; attempts: number; firstAttempt?: number; frozen?: string; held?: boolean };
const escape = (v: unknown) => String(v || "a definir").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
export function emailTemplate(events: EmailEvent[], origin: string) {
  const category = emailCategories[events[0].category];
  const lines = events.map(e => ({ ...e, url: e.category === "weekly" ? origin : `${origin}/?${new URLSearchParams({ board: e.board.id, ...(e.itemId ? { item: e.itemId } : {}) })}` }));
  return {
    subject: `Farol · ${category}`,
    text: `${category}\n\n${lines.map(e => `${e.name}\n${e.summary || ""}\nPrazo: ${e.due || "a definir"}\nResponsável: ${e.responsiblePerson || "a definir"}\n${e.url}`).join("\n\n")}\n\nPara desligar este aviso: Configurações → E-mail → ${category}.`,
    html: `<html lang="pt-BR"><body style="background:#F5EEDD;color:#071C30;font-family:Arial,sans-serif;padding:24px"><h1>Farol</h1><h2>${escape(category)}</h2>${lines.map(e => `<article><h3>${escape(e.name)}</h3>${e.summary ? `<pre style="white-space:pre-wrap">${escape(e.summary)}</pre>` : ""}<p>Prazo: ${escape(e.due)}<br>Responsável: ${escape(e.responsiblePerson)}</p><a style="color:#071C30;background:#28D7D1;padding:8px" href="${escape(e.url)}">Abrir no Farol</a></article>`).join("<hr>")}<footer><p>Notificação interna da Gestão Marine. Para desligar este aviso: Configurações → E-mail → ${escape(category)}.</p></footer></body></html>`,
  };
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
      batch.frozen = JSON.stringify({ from: this.env.EMAIL_FROM, to: [member.email], reply_to: this.env.EMAIL_REPLY_TO, ...emailTemplate(allowed, this.env.APP_ORIGIN) });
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
