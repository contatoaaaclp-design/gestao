import { z } from "zod";
import { batchInput } from "../shared/batch";
import { itemInput } from "../shared/model";
export function productivityOpenapi<T extends { paths: Record<string, any>; components: any; info: any }>(doc: T) {
  const string = { type: "string" }, parameter = (name: string, location = "path", required = true) => ({ name, in: location, required, schema: string });
  const error = { type: "object", required: ["error", "code", "requestId", "action", "retryable"], properties: { error: string, code: string, requestId: string, action: string, retryable: { type: "boolean" }, details: { type: "array", items: { type: "object", properties: { path: { type: "array", items: {} }, message: string } } } } };
  const item = { ...z.toJSONSchema(itemInput), additionalProperties: true, required: ["id", "boardId", "name", "status", "priority", "owner", "due", "description", "values", "createdAt", "updatedAt"], properties: { ...z.toJSONSchema(itemInput).properties, id: string, boardId: string, updatedAt: string, createdAt: string, calendarSync: { type: "object" } } };
  const row = { type: "object", properties: { itemId: string, name: string, state: { enum: ["ready", "applied", "failed", "pending"] }, before: { type: "object" }, after: { type: "object" }, updatedAt: string, calendarAffected: { type: "boolean" }, error: string, status: { type: "integer" } } };
  const batch = { type: "object", required: ["operationId", "applied", "results", "atomic", "hasMore"], properties: { operationId: string, applied: { type: "boolean" }, atomic: { const: false }, hasMore: { type: "boolean" }, results: { type: "array", items: row } } };
  const response = (schema: object) => ({ description: "Resultado autorizado", content: { "application/json": { schema } } });
  const operation = (operationId: string, summary: string, parameters: object[], schema: object, input?: object) => ({ operationId, summary, security: [{ connectorToken: [] }], parameters,
    responses: { "200": response(schema), ...(input ? { "201": response(schema) } : {}) },
    ...(input ? { requestBody: { required: true, content: { "application/json": { schema: input } } } } : {}) });
  const bid = [parameter("boardId")], iid = [...bid, parameter("itemId")];
  doc.paths["/connector/boards/{boardId}/items/batch"] = { post: operation("batchUpdateItems", "Prévia e execução de até 20 itens. Exige write. apply=false não grava; apply=true grava até um item por chamada para respeitar cotas. Enquanto hasMore=true, repita exatamente operationId e corpo; sucessos não se repetem. Conflitos exigem nova prévia/operação.", bid, batch, z.toJSONSchema(batchInput)) };
  doc.paths["/connector/boards/{boardId}/search"] = { get: operation("searchBoardItems", "Buscar título, descrição e valores no quadro; filtros exatos e paginação obrigatória, inclusive em página vazia.", [...bid, parameter("q", "query"), ...["status", "owner", "department", "pageToken"].map(p => parameter(p, "query", false))], { type: "object", properties: { items: { type: "array", items: item }, nextPageToken: string, coverage: { const: "page" }, action: string } }) };
  doc.paths["/connector/boards/{boardId}/items/{itemId}/context"] = { get: operation("getItemContext", "Consultar demanda com até 10 comentários recentes e 20 dependências; seguir commentsCursor quando houver.", [...iid, parameter("commentsCursor", "query", false)], { type: "object", properties: { item, comments: { type: "object", properties: { items: { type: "array", items: { type: "object", properties: { id: string, text: string, createdAt: string } } }, nextPageToken: string } }, dependencies: { type: "array", items: { type: "object", properties: { id: string, name: string, status: string, due: string } } }, dependenciesTruncated: { type: "boolean" } } }) };
  const text = { type: "object", required: ["title", "text"], additionalProperties: false, properties: { title: { type: "string", minLength: 1, maxLength: 240 }, text: { type: "string", maxLength: 100000 } } };
  const textResult = { type: "object", properties: { ...text.properties, id: string, updatedAt: string, format: { const: "text" } } };
  doc.paths["/connector/boards/{boardId}/documents/{documentId}/text"] = {
    get: operation("readDocumentText", "Ler documento como texto, incluindo Markdown literal; não é HTML.", [...bid, parameter("documentId")], textResult),
    put: operation("saveDocumentText", "Criar ou substituir texto pelo mesmo ID. Exige write e permissão estrutural. Em documento existente, If-Match é obrigatório. Mantém compatibilidade com Yjs.", [...bid, parameter("documentId"), parameter("If-Match", "header", false)], textResult, text),
  };
  const itemOperations = doc.paths["/connector/boards/{boardId}/items/{itemId}"];
  for (const method of ["get", "put", "patch"]) if (itemOperations?.[method]) for (const status of Object.keys(itemOperations[method].responses)) if (status.startsWith("2")) itemOperations[method].responses[status] = response(item);
  const proposal = doc.paths["/connector/proposals"].post.requestBody.content["application/json"].schema.properties.payload.properties;
  for (const key of ["eventStartAt", "eventEndAt", "eventTimeZone"]) proposal[key] = z.toJSONSchema(itemInput).properties?.[key];
  for (const path of Object.values(doc.paths)) for (const op of Object.values(path) as any[]) if (op?.responses) {
    for (const status of ["400", "401", "403", "404", "409", "413", "428", "429", "500", "502", "503"]) op.responses[status] = { ...response(error), description: "Erro com código estável e ação de recuperação. Repetir escritas somente com chave/ID idempotente.", headers: { "X-Request-Id": { schema: string }, ...(["429", "503"].includes(status) ? { "Retry-After": { schema: string } } : {}) } };
  }
  return { ...doc, components: { ...doc.components, schemas: { ...doc.components.schemas, Item: item, ApiError: error, BatchResult: batch } }, info: { ...doc.info, version: "1.4.0" } };
}
