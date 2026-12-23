import { guestColumns, guestInput, type GuestView } from "../shared/guest";
import { columnText } from "../shared/columns";
import { canAccess, type Board, type Item, type Member } from "../shared/model";
import { admin, boardAccess, type Actor } from "./auth";
import { DB, HttpError, digest, id, now } from "./db";
const headers = { "Cache-Control":"no-store, max-age=0", "Referrer-Policy":"no-referrer", "X-Content-Type-Options":"nosniff", "X-Robots-Tag":"noindex, nofollow, noarchive" };
const esc = (value:unknown) => String(value ?? "").replace(/[&<>"']/g,c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
export async function guestRoute(request:Request, db:DB, actor:Actor, path:string) {
  const match = path.match(/^\/boards\/([\w-]+)\/guest-views(?:\/([\w-]+))?$/);
  if (!match) return null;
  admin(actor);
  const board = await boardAccess(db,actor,match[1]);
  if (board.accessPolicy === "mesa") throw new HttpError(403,"Quadros exclusivos da mesa não podem ter links externos.");
  const collection = `boards/${board.id}/guestViews`;
  if (request.method === "GET" && !match[2]) {
    const page = await db.page<GuestView>(collection,100,new URL(request.url).searchParams.get("pageToken") ?? "");
    return Response.json(page,{headers});
  }
  if (request.method === "POST" && !match[2]) {
    const input = guestInput.parse(await request.json());
    if (input.expiresAt <= now() || Date.parse(input.expiresAt) > Date.now()+90*86400000) throw new HttpError(400,"Escolha uma expiração futura de até 90 dias.");
    const available = guestColumns(board);
    if (new Set(input.columns).size !== input.columns.length || input.columns.some(c => !available.some(a => a.id === c))) throw new HttpError(400,"Coluna não permitida na visão pública.");
    if (input.group && !board.groups.includes(input.group)) throw new HttpError(400,"Grupo inválido.");
    const secret = id()+"-"+id(), viewId = id();
    const view:GuestView = {...input,id:viewId,boardId:board.id,createdBy:actor.uid,createdAt:now(),revoked:false,lastAccessAt:""};
    await db.commit([{path:`${collection}/${viewId}`,data:view,create:true},{path:`guestLinks/${await digest(secret)}`,data:{boardId:board.id,viewId},create:true}]);
    return Response.json({view,url:`${db.env.APP_ORIGIN}/guest/${secret}`},{status:201,headers});
  }
  if (request.method === "DELETE" && match[2]) {
    const prior = await db.versioned<GuestView>(`${collection}/${match[2]}`);
    if (!prior) throw new HttpError(404,"Link não encontrado.");
    await db.commit([{path:`${collection}/${match[2]}`,data:{...prior.data,revoked:true,revokedBy:actor.uid,revokedAt:now()},updateTime:prior.updateTime}]);
    return Response.json({ok:true},{headers});
  }
  throw new HttpError(405,"Método não permitido.");
}
export async function publicGuest(request:Request, db:DB, secret:string) {
  if (request.method !== "GET") throw new HttpError(405,"Visão somente leitura.");
  if (!/^[\w-]{73}$/.test(secret)) throw new HttpError(404,"Link indisponível.");
  const link = await db.get<{boardId:string;viewId:string}>(`guestLinks/${await digest(secret)}`);
  if (!link) throw new HttpError(404,"Link indisponível.");
  const viewPath = `boards/${link.boardId}/guestViews/${link.viewId}`;
  const view = await db.versioned<GuestView>(viewPath);
  if (!view || view.data.revoked || view.data.expiresAt <= now()) throw new HttpError(410,"Link revogado ou expirado.");
  const board = await db.versioned<Board>(`boards/${link.boardId}`);
  const creator = await db.versioned<Member>(`members/${view.data.createdBy}`);
  if (!board || board.data.archived || board.data.accessPolicy === "mesa" || !creator?.data.active || creator.data.role !== "admin" || !canAccess(board.data,creator.data.id,creator.data.role,creator.data.teamIds)) throw new HttpError(410,"Link indisponível.");
  const available = guestColumns(board.data);
  const columns = view.data.columns.map(c => available.find(a => a.id === c)).filter((c):c is NonNullable<typeof c> => !!c);
  const url = new URL(request.url);
  const page = await db.page<Item>(`boards/${link.boardId}/items`,100,url.searchParams.get("pageToken") ?? "");
  const rows = page.items.filter(i => !i.deleted && !i.archived && !i.managedRecord && (!view.data.status || view.data.status === i.status) && (!view.data.group || view.data.group === i.group) && (!view.data.itemIds.length || view.data.itemIds.includes(i.id)));
  await db.commit([
    {path:viewPath,data:{...view.data,lastAccessAt:now()},updateTime:view.updateTime},
  ]);
  const next = page.nextPageToken ? `<a href="?pageToken=${esc(encodeURIComponent(page.nextPageToken))}">Próxima página</a>` : "";
  const cells = (item:Item) => columns.map(c => {
    const custom = board.data.columns.find(a => a.id === c.id);
    const value = custom ? columnText(custom,item.values[c.id]) : String(item[c.id as keyof Item] ?? "");
    return `<td>${esc(value || (c.id === "due" ? "prazo a definir" : "a definir"))}</td>`;
  }).join("");
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(view.data.name)} · Farol</title><link rel="stylesheet" href="/guest.css"></head><body><main><h1>${esc(view.data.name)}</h1><p>Visão somente leitura · expira em ${esc(new Date(view.data.expiresAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}))}</p><p>Somente as colunas e os filtros escolhidos pela mesa. Anexos e comentários não são compartilhados.</p><div role="region" aria-label="Itens compartilhados" tabindex="0"><table><thead><tr>${columns.map(c=>`<th scope="col">${esc(c.name)}</th>`).join("")}</tr></thead><tbody>${rows.map(i=>`<tr>${cells(i)}</tr>`).join("")}</tbody></table></div>${rows.length ? "" : "<p>Nenhum item nesta página.</p>"}${next}<p><a href="${esc(url.pathname)}">Atualizar visão</a></p></main></body></html>`;
  return new Response(html,{headers:{...headers,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}});
}
