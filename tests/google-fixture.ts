import { DB, HttpError, type Env } from "../worker/db";
import { type Actor } from "../worker/auth";
import { type Member, newItem } from "../shared/model";
import { marineBoards, departmentAccounts } from "../shared/marine";
import { oauthCallback, oauthStart } from "../worker/integrations";

export const googleMember: Member = { id: "mesa", ...departmentAccounts[0], name: "Mesa", active: true, capacity: 40, teamIds: ["mesa"] };
export function googleFixture() {
  const env = { APP_ORIGIN: "https://farol.example.test", GOOGLE_CLIENT_ID: "mock-client", GOOGLE_CLIENT_SECRET: "mock-secret", INTEGRATION_KEY: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" } as Env;
  const db = new DB(env);
  const records = new Map<string, any>(); const versions = new Map<string, number>();
  const board = marineBoards(new Date().toISOString()).find(b => b.id === "marine-2027-atas")!;
  const member = { ...googleMember };
  const actor: Actor = { uid: member.id, member, connector: false, scopes: [], boardIds: [] };
  const item = { ...newItem(board.id, "Ata de teste", board.groups[0]), id: "teste", due: "2027-09-04", description: "Texto aprovado da ata." };
  records.set(`members/${member.id}`, member); records.set(`boards/${board.id}`, board); records.set(`boards/${board.id}/items/${item.id}`, item);
  const write = (p: string, value: any) => { records.set(p, structuredClone(value)); versions.set(p, (versions.get(p) ?? 0) + 1); };
  db.get = async <T>(p: string) => { db.requestCount++; return structuredClone(records.get(p) ?? null) as T | null; };
  db.getMany = async <T>(paths: string[]) => new Map(paths.filter(path => records.has(path)).map(path => [path, structuredClone(records.get(path)) as T]));
  db.versioned = async <T>(p: string) => { db.requestCount++; return records.has(p) ? { data: structuredClone(records.get(p)) as T, updateTime: String(versions.get(p) ?? 0) } : null; };
  db.versionedMany = async <T>(paths: string[]) => new Map((await Promise.all(paths.map(async path => [path, await db.versioned<T>(path)] as const))).filter((entry): entry is readonly [string, { data: T; updateTime: string }] => !!entry[1]));
  db.list = async <T>(p: string, n = 100) => [...records].filter(([key]) => key.startsWith(p + "/") && !key.slice(p.length + 1).includes("/")).slice(0, n).map(([, v]) => structuredClone(v) as T);
  db.set = async (p, value) => { write(p, value); };
  db.patch = async (p, value, updateTime) => { if (!records.has(p) || (updateTime !== undefined && updateTime !== String(versions.get(p) ?? 0))) throw new HttpError(409, "Conflict"); write(p, { ...records.get(p), ...value }); };
  db.remove = async p => { records.delete(p); };
  db.query = async <T>(p: string, filters: any[]) => [...records].filter(([k, v]) => k.startsWith(p + "/") && filters.every(f => v[f.field] === f.value)).map(([, v]) => structuredClone(v) as T);
  db.commit = async writes => {
    for (const w of writes) if ((w.create && records.has(w.path)) || (w.updateTime !== undefined && w.updateTime !== String(versions.get(w.path) ?? 0))) throw new HttpError(409, "Conflict");
    for (const w of writes) write(w.path, w.data);
  };
  const calls: { url: string; method: string; body?: any }[] = [];
  const events = new Map<string, any>(), files = new Set<string>();
  let generated = 0, refreshes = 0;
  const mockFetch: typeof fetch = async (url, init) => {
    const target = String(url), method = init?.method ?? "GET";
    calls.push({ url: target, method, body: init?.body });
    if (target.endsWith("/token")) {
      const form = init?.body as URLSearchParams;
      if (form.get("grant_type") === "refresh_token") { refreshes++; return Response.json({ access_token: "refreshed-mock", expires_in: 3600 }); }
      return Response.json({ access_token: "access-mock", refresh_token: "refresh-mock-private", expires_in: 0, scope: "openid email https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/drive.file" });
    }
    if (target.endsWith("/userinfo")) return Response.json({ email: member.email, email_verified: true });
    if (target.endsWith("/revoke")) return new Response(null, { status: 200 });
    if (target.includes("/calendar/")) {
      const value = typeof init?.body === "string" ? JSON.parse(init.body) : {};
      const id = target.split("/").at(-1)!;
      if (method === "POST") { if (events.has(value.id)) return new Response(null, { status: 409 }); events.set(value.id, value); return Response.json(value); }
      if (method === "PUT") { if (!events.has(id)) return new Response(null, { status: 404 }); events.set(id, value); return Response.json(value); }
      if (method === "DELETE") { events.delete(id); return new Response(null, { status: 204 }); }
    }
    if (target.includes("/generateIds")) return Response.json({ ids: [`mock_file_${++generated}`] });
    if (target.includes("/drive/")) {
      const value = typeof init?.body === "string" ? JSON.parse(init.body) : JSON.parse(new TextDecoder().decode(init!.body as Uint8Array).split("\r\n\r\n")[1].split("\r\n--")[0]);
      if (files.has(value.id)) return new Response(null, { status: 409 }); files.add(value.id); return Response.json({ id: value.id });
    }
    throw Error(`Unexpected external request: ${target}`);
  };
  const connect = async () => {
    const { url } = await oauthStart(db, actor, "google");
    const auth = new URL(url); const callback = new URL(env.APP_ORIGIN + "/api/v1/integrations/google/callback");
    callback.searchParams.set("state", auth.searchParams.get("state")!); callback.searchParams.set("code", "mock-code");
    await oauthCallback(db, "google", callback); return { auth, callback };
  };
  const request = (kind: string, method = "POST", body?: unknown) => new Request(`${env.APP_ORIGIN}/api/v1/boards/${board.id}/items/${item.id}/google/${kind}`, { method, ...(body ? { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } } : {}) });
  return { db, env, records, board, item, member, actor, calls, events, files, mockFetch, connect, request, refreshes: () => refreshes };
}
