import { z } from "zod";
import { DB, HttpError, type Env } from "./db";
import { admin, interactive, type Actor } from "./auth";
import { type Board, type Item, type Member } from "../shared/model";
import { departmentAccounts } from "../shared/marine";
import { defaultEmailPreferences, type EmailCategory } from "../shared/email";

export type EmailEvent = {
  id: string; category: EmailCategory; createdAt: string;
  board: Board; target: string; itemId?: string;
  name: string; due?: string; responsiblePerson?: string;
  summary?: string;
  proposalId?: string;
};
export const emailEnabled = (env: Env) => !!(env.RESEND_API_KEY && env.EMAIL_FROM && env.EMAIL_REPLY_TO && env.EMAIL_QUEUE);
export async function emailCall(env: Env, path: string, data: unknown) {
  if (!env.EMAIL_QUEUE) throw new HttpError(503, "Fila de e-mail indisponível; o evento foi preservado.");
  const response = await env.EMAIL_QUEUE.get(env.EMAIL_QUEUE.idFromName("farol-email-v1")).fetch(
    new Request(`https://email.internal${path}`, { method: "POST", body: JSON.stringify(data) }),
  );
  if (!response.ok) throw new HttpError(503, "Fila de e-mail indisponível; tente novamente.");
  return response.json() as Promise<any>;
}
export function emailEvent(id: string, category: EmailCategory, board: Board, item: Partial<Item>, department = item.department || board.department || (category === "proposal" || board.accessPolicy === "mesa" ? "Mesa" : "")): EmailEvent | null {
  const account = departmentAccounts.find(a => a.department === department);
  if (!account) return null;
  return { id, category, board, target: account.email, createdAt: new Date().toISOString(),
    itemId: item.id, name: item.name || "a definir", due: item.due, responsiblePerson: item.responsiblePerson };
}
// Stored atomically with the originating change, drained by the existing event job.
export function emailOutbox(event: EmailEvent | null) {
  return event ? [{ path: `automationEvents/email-${event.id}`, data: { id: `email-${event.id}`, emailOnly: true, email: event, attempts: 0, createdAt: event.createdAt }, create: true }] : [];
}
export async function emailRoute(request: Request, db: DB, actor: Actor, path: string) {
  if (!path.startsWith("/email")) return null;
  interactive(actor);
  if (path === "/email" && request.method === "GET") {
    const settings = db.env.EMAIL_QUEUE ? await emailCall(db.env, "/settings", { member: actor.member }) : { preferences: defaultEmailPreferences };
    return Response.json({ ...settings, configured: emailEnabled(db.env) }, { headers: { "Cache-Control": "no-store" } });
  }
  if (path === "/email" && request.method === "PUT") {
    const preferences = z.object({ proposal: z.boolean(), deadline: z.boolean(), assignment: z.boolean(), weekly: z.boolean(), meeting: z.boolean() }).strict().parse(await request.json());
    await emailCall(db.env, "/preferences", { member: actor.member, preferences });
    return Response.json({ ok: true });
  }
  if (path === "/email/test" && request.method === "POST") {
    admin(actor);
    if (!emailEnabled(db.env)) throw new HttpError(503, "Configure o Resend, o domínio e o remetente antes do teste.");
    const { operationId } = z.object({ operationId: z.uuid() }).strict().parse(await request.json());
    await emailCall(db.env, "/test", { member: actor.member, operationId });
    return Response.json({ queued: true });
  }
  if (path === "/email/retry" && request.method === "POST") {
    admin(actor);
    const input = z.object({ batchId:z.uuid(), confirmedNotDelivered:z.literal(true) }).strict().parse(await request.json());
    await emailCall(db.env, "/retry", input);
    return Response.json({ queued:true });
  }
  if (path === "/email/reconcile" && request.method === "POST") {
    admin(actor);
    z.object({ reviewed:z.literal(true) }).strict().parse(await request.json());
    const locks = await emailCall(db.env,"/locks",{});
    // Explicit maintenance only. Normal delivery never reads Firestore.
    const versions = await db.versionedMany<any>(locks.map((l:any)=>l.path));
    await emailCall(db.env,"/reconcile",{locks,writes:locks.map((l:any)=>({path:l.path,data:versions.get(l.path)?.data ?? null,version:versions.get(l.path)?.updateTime ?? new Date().toISOString()}))});
    return Response.json({ reconciled:locks.length });
  }
  throw new HttpError(405, "Método não permitido.");
}
