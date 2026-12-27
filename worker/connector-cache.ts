import type { Actor } from "./auth";
import { DB, digest } from "./db";
import { canAccess, type Board } from "../shared/model";
import { credentialAllowsBoard } from "../shared/connector";

// Private isolate memory only. Authentication and current scopes are checked on
// every request; no credentials or account data enter a public/CDN cache.
const cache = new Map<string, { until: number; body: string; etag: string; boardIds: string[] }>();
export function clearConnectorCache() { cache.clear(); }
export async function connectorResponse(request: Request, db: DB, actor: Actor, run: () => Promise<Response>) {
  const key = JSON.stringify([db.env.FIREBASE_PROJECT_ID, request.url, actor.tokenId, actor.uid,
    actor.scopes, actor.boardScope, actor.boardIds, actor.member]);
  const readable = request.method === "GET" && !/\/files(?:\/|$)|\/form(?:\?|$)/.test(new URL(request.url).pathname);
  const prior = readable ? cache.get(key) : undefined;
  let hit = prior && prior.until > Date.now() ? prior : undefined;
  if (hit?.boardIds.length) {
    const boards = await db.getMany<Board>(hit.boardIds.map(id => `boards/${id}`));
    if (hit.boardIds.some(id => {
      const board = boards.get(`boards/${id}`);
      return !board || !credentialAllowsBoard(actor, id) || !canAccess(board, actor.uid, actor.member.role, actor.member.teamIds);
    })) { cache.delete(key); hit = undefined; }
  }
  let response: Response, entry = hit;
  if (hit) response = new Response(hit.body, { headers: { "Content-Type": "application/json" } });
  else {
    response = await run();
    if (request.method !== "GET" && response.ok) clearConnectorCache();
    if (readable && response.ok && response.headers.get("Content-Type")?.includes("application/json")) {
      const body = await response.clone().text();
      const boardIds = new Set<string>();
      const collect = (value: any) => {
        if (!value || typeof value !== "object") return;
        if (typeof value.boardId === "string") boardIds.add(value.boardId);
        if (Array.isArray(value.boards)) for (const board of value.boards) boardIds.add(board.boardId ?? board.id);
        for (const value2 of Object.values(value)) if (value2 && typeof value2 === "object") {
          if (Array.isArray(value2)) value2.forEach(collect); else collect(value2);
        }
      };
      collect(JSON.parse(body));
      const routeBoard = new URL(request.url).pathname.match(/\/boards\/([\w-]+)/)?.[1];
      if (routeBoard) boardIds.add(routeBoard);
      entry = { until: Date.now() + 30000, body, etag: `"${await digest(body)}"`, boardIds: [...boardIds] };
      if (body.length <= 250000) {
        if (cache.size >= 100) cache.delete(cache.keys().next().value!);
        cache.set(key, entry);
      }
    }
  }
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "private, no-cache");
  headers.set("Vary", "Authorization");
  headers.set("X-Farol-Cache", hit ? "hit" : "miss");
  headers.set("X-Farol-Firestore-Requests", String(db.requestCount));
  headers.set("X-Farol-Poll-After", "60");
  if (entry) headers.set("ETag", entry.etag);
  const tags = request.headers.get("If-None-Match")?.split(",").map(v => v.trim().replace(/^W\//, "")) ?? [];
  if (entry && (tags.includes(entry.etag) || tags.includes("*"))) return new Response(null, { status: 304, headers });
  return new Response(response.body, { status: response.status, headers });
}
