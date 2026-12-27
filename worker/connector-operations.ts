import { renameConnectorGroup } from "./connector-groups";
import { manageForm, formCsv } from "./forms";
import { boardReadRoute } from "./board-read";
import { canEditBoard, type Board, type Item } from "../shared/model";
import { financeInput } from "../shared/finance";
import { DB, HttpError, id, now } from "./db";
import { boardAccess, boardWrite, itemWrite, operational, type Actor } from "./auth";
import { saveBoard, saveChild, saveItem } from "./operations";
import { startUpload, completeUpload, downloadFile, storage } from "./files";
import { categoryRoute } from "./columns";
import { marineRoute } from "./marine";
import { recurrenceRoute } from "./recurrence";

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
async function body(request: Request) {
  if (Number(request.headers.get("Content-Length") ?? 0) > 1000000) throw new HttpError(413, "Solicitação muito grande.");
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > 1000000) throw new HttpError(413, "Solicitação muito grande.");
  try { return JSON.parse(text); } catch { throw new HttpError(400, "JSON inválido."); }
}
export function directPermission(actor: Actor, method: string) {
  if (!actor.scopes.includes("read")) throw new HttpError(403, "Consulta não autorizada.");
  if (method !== "GET") operational(actor);
  if (method === "DELETE" && !actor.scopes.includes("delete")) throw new HttpError(403, "Exclusão não autorizada nesta credencial.");
}
async function audit(db: DB, actor: Actor, board: Board, text: string, itemId = "") {
  const activityId = id();
  await db.set(`boards/${board.id}/activities/${activityId}`, { id: activityId, boardId: board.id, itemId, text, author: actor.member.name, tokenId: actor.tokenId, createdAt: now() });
}

export async function connectorOperations(request: Request, db: DB, actor: Actor, path: string) {
  const method = request.method, url = new URL(request.url);
  if (path === "/connector/permissions" && method === "GET") return json({
    boardScope: actor.boardScope ?? "selected", boardIds: actor.boardIds, scopes: actor.scopes,
    role: actor.member.role, department: actor.member.department ?? "", canCreateBoards: actor.boardScope === "all" && actor.member.role === "admin" && actor.scopes.includes("write"),
    writesRequireConfirmation: !actor.scopes.includes("write"),
    credential: actor.credential ?? null,
    expiresSoon: !!actor.credential?.expiresAt && Date.parse(actor.credential.expiresAt) - Date.now() < 30 * 86400000,
    permissions: { read: actor.scopes.includes("read"), propose: actor.scopes.includes("propose"),
      write: actor.scopes.includes("write"), archive: actor.scopes.includes("archive") || actor.scopes.includes("delete"), delete: actor.scopes.includes("delete") },
  });
  const relative = path.replace(/^\/connector/, "");
  if (!/^\/(boards(?:\/|$)|marine\/boards\/)/.test(relative)) return null;
  directPermission(actor, method);
  if (["POST", "PUT", "PATCH"].includes(method)) {
    const input = await body(request);
    if (relative.includes("/columns/") && input.action === "delete" && !actor.scopes.includes("delete")) throw new HttpError(403, "Excluir opção exige exclusão autorizada.");
    request = new Request(request.url, { method, headers: request.headers, body: JSON.stringify(input) });
  }

  if (relative === "/boards" && method === "POST") {
    if (actor.boardScope !== "all") throw new HttpError(403, "Criar quadros exige todos os quadros acessíveis.");
    const board = await saveBoard(db, actor, id(), await body(request));
    await audit(db, actor, board, "Quadro criado pela API.");
    return json(board, 201);
  }
  const match = relative.match(/^\/boards\/([\w-]+)(?:\/(.*))?$/);
  if (match) {
    const [, boardId, suffix = ""] = match;
    // PUT can create a board at a client-generated ID, under the same creation policy.
    if (!suffix && method === "PUT") {
      const input = await body(request);
      if (input.archived === true && !actor.scopes.includes("archive") && !actor.scopes.includes("delete")) throw new HttpError(403, "Arquivar exige escopo archive.");
      const previous = await db.get<Board>(`boards/${boardId}`);
      if (previous && input.groups && previous.groups.some(g => !input.groups.includes(g))) throw new HttpError(403, "Use a operação de renomear grupo; exclusão de grupo não está disponível no conector.");
      if (previous && input.columns && previous.columns.some(c => !input.columns.some((n: any) => n.id === c.id)) && !actor.scopes.includes("delete")) throw new HttpError(403, "Remover coluna exige exclusão autorizada.");
      const board = await saveBoard(db, actor, boardId, input);
      await audit(db, actor, board, "Quadro salvo pela API.");
      return json(board);
    }
    const board = await boardAccess(db, actor, boardId);
    if (suffix === "groups/rename" && method === "PATCH") return json(await renameConnectorGroup(db, actor, boardId, await body(request)));
    if (!suffix && method === "GET") return json({ ...board, permissions: { editBoard: canEditBoard(board, actor.member), write: actor.scopes.includes("write"), delete: actor.scopes.includes("delete") } });
    if (!suffix && method === "PATCH") {
      const patch = await body(request);
      if (patch.archived === true && !actor.scopes.includes("archive") && !actor.scopes.includes("delete")) throw new HttpError(403, "Arquivar exige escopo archive.");
      if (patch.groups && board.groups.some(g => !patch.groups.includes(g))) throw new HttpError(403, "Use a operação de renomear grupo; exclusão de grupo não está disponível no conector.");
      if (patch.columns && board.columns.some(c => !patch.columns.some((n: any) => n.id === c.id)) && !actor.scopes.includes("delete")) throw new HttpError(403, "Remover coluna exige exclusão autorizada.");
      const updated = await saveBoard(db, actor, boardId, { ...board, ...patch });
      await audit(db, actor, updated, "Quadro atualizado pela API.");
      return json(updated);
    }
    if (!suffix && method === "DELETE") {
      const updated = await saveBoard(db, actor, boardId, { ...board, archived: true });
      await audit(db, actor, updated, "Quadro excluído pela API (arquivado; dados preservados para restauração).");
      return json({ ok: true, archived: true, boardId });
    }
    if (suffix === "form") {
      boardWrite(actor, board);
      if (board.accessPolicy === "mesa") throw new HttpError(403, "Financeiro não permite formulários públicos.");
      if (method === "GET" && url.searchParams.get("export") === "csv") return json({ csv: await (await formCsv(db, board)).text() });
      if (["GET", "POST", "DELETE"].includes(method)) return json(await manageForm(db, board, method, method === "POST" ? await body(request) : {}, db.env.APP_ORIGIN || url.origin));
    }
    const itemHistory = await boardReadRoute(request, db, actor, relative);
    if (itemHistory) return itemHistory;
    const files = suffix.match(/^items\/([\w-]+)\/files(?:\/([\w-]+))?(\/complete)?$/);
    if (files) {
      const item = await db.get<Item>(`boards/${boardId}/items/${files[1]}`);
      if (!item || item.deleted) throw new HttpError(404, "Item não encontrado.");
      if (method !== "GET") itemWrite(actor, board, item);
      if (method === "GET" && files[2]) return json(await downloadFile(db, boardId, item.id, files[2]));
      if (method === "POST" && !files[2]) return json(await startUpload(db, boardId, item.id, await body(request)));
      if (method === "POST" && files[3]) return json(await completeUpload(db, boardId, item.id, files[2]));
      if (method === "DELETE" && files[2]) {
        const file = await db.get<any>(`boards/${boardId}/attachments/${files[2]}`);
        if (!file || file.itemId !== item.id) throw new HttpError(404, "Anexo não encontrado.");
        await storage(db, "/object/gestao", { method: "DELETE", body: JSON.stringify({ prefixes: [file.path] }) });
        const activityId = id();
        await db.removeWithAudit(`boards/${boardId}/attachments/${files[2]}`, `boards/${boardId}/activities/${activityId}`, { id: activityId, boardId, itemId: item.id, text: `Anexo excluído pela API: ${file.name}`, author: actor.member.name, tokenId: actor.tokenId, createdAt: now() });
        return json({ ok: true });
      }
      throw new HttpError(405, "Método não permitido.");
    }
    if (suffix.startsWith("columns/")) {
      const result = await categoryRoute(request, db, actor, relative);
      if (result) return result;
    }
    const resource = suffix.match(/^(items|comments|automations|documents|templates|activities|attachments|finance)(?:\/([\w-]+))?$/);
    if (resource) {
      const [, kind, resourceId] = resource, collection = `boards/${boardId}/${kind}`;
      if (kind === "finance" && (actor.member.role !== "admin" || board.accessPolicy !== "mesa" || !board.id.endsWith("-financeiro"))) throw new HttpError(403, "Financeiro restrito à mesa.");
      if (method === "GET") {
        if (!resourceId) { const page = await db.page<any>(collection, 100, url.searchParams.get("pageToken") ?? ""); return json({ ...page, items: page.items.filter(row => !row.deleted) }); }
        const record = await db.get<any>(`${collection}/${resourceId}`);
        if (!record || record.deleted) throw new HttpError(404, "Registro não encontrado.");
        return json(record);
      }
      if (["activities", "attachments"].includes(kind)) throw new HttpError(405, "Use os arquivos do item; o histórico é somente leitura.");
      const targetId = resourceId ?? id(), targetPath = `${collection}/${targetId}`;
      const previousVersion = await db.versioned<any>(targetPath);
      const previous = previousVersion?.data;
      if (method === "DELETE") {
        if (!previous) throw new HttpError(404, "Registro não encontrado.");
        if (kind === "items") return json(await saveItem(db, actor, board, targetId, { ...previous, deleted: true }, true, request.headers.get("If-Match") ?? undefined));
        if (kind === "comments") {
          const item = await db.get<Item>(`boards/${boardId}/items/${previous.itemId}`);
          if (!item) throw new HttpError(404, "Item não encontrado.");
          itemWrite(actor, board, item);
        } else boardWrite(actor, board);
        const activityId = id();
        const activity = { id: activityId, boardId, itemId: previous.itemId ?? "", text: `${kind}: registro excluído pela API (${targetId}).`, author: actor.member.name, tokenId: actor.tokenId, createdAt: now() };
        if (kind === "finance") await db.commit([
          { path: targetPath, data: { ...previous, deleted: true, updatedAt: now() }, updateTime: previousVersion?.updateTime },
          { path: `boards/${boardId}/activities/${activityId}`, data: activity, create: true },
        ]);
        else await db.removeWithAudit(targetPath, `boards/${boardId}/activities/${activityId}`, activity, previousVersion?.updateTime);
        return json({ ok: true, deleted: true });
      }
      if (!["POST", "PUT", "PATCH"].includes(method) || (method === "PATCH" && !previous)) throw new HttpError(405, "Método não permitido.");
      if (method === "POST" && resourceId) throw new HttpError(405, "POST deve usar a coleção.");
      const input = await body(request);
      if (kind === "items" && input.deleted === true && !actor.scopes.includes("delete")) throw new HttpError(403, "Excluir exige escopo delete.");
      if (kind === "items" && input.archived === true && !actor.scopes.includes("archive") && !actor.scopes.includes("delete")) throw new HttpError(403, "Arquivar exige escopo archive.");
      if (["items", "comments", "automations", "documents"].includes(kind)) {
        const value = kind === "items" ? { ...previous, ...input, ...(input.values ? { values: { ...(previous?.values ?? {}), ...input.values } } : {}) } : { ...previous, ...input };
        const result = await saveChild(db, actor, board, kind, targetId, value, request.headers.get("If-Match") ?? undefined);
        return json(result, previous ? 200 : 201);
      }
      boardWrite(actor, board);
      if (kind === "finance") {
        const value = financeInput.parse({ ...previous, ...input });
        const result = { ...value, id: targetId, boardId, createdBy: previous?.createdBy ?? actor.uid, createdAt: previous?.createdAt ?? now(), updatedAt: now() };
        const activityId = id();
        await db.commit([
          { path: targetPath, data: result, ...(previousVersion ? { updateTime: previousVersion.updateTime } : { create: true }) },
          { path: `boards/${boardId}/activities/${activityId}`, data: { id: activityId, boardId, itemId: "", text: `Lançamento ${previous ? "atualizado" : "criado"} pela API: ${targetId}`, author: actor.member.name, tokenId: actor.tokenId, createdAt: now() }, create: true },
        ]);
        return json(result, previous ? 200 : 201);
      }
      // Templates are derived from an existing item through the application's validator.
      if (kind === "templates") return (await marineRoute(new Request(request.url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) }), db, actor, `/marine/boards/${boardId}/templates/${targetId}`))!;
    }
    throw new HttpError(405, "Operação de quadro não disponível neste caminho.");
  }
  if (relative.startsWith("/marine/boards/")) {
    const recurrence = await recurrenceRoute(request, db, actor, relative);
    if (recurrence) return recurrence;
    return marineRoute(request, db, actor, relative);
  }
  return null;
}
