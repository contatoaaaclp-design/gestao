import { z } from "zod";
import { boardInput } from "./operations";
import { itemInput } from "../shared/model";
import { financeInput } from "../shared/finance";
import { publicFormSchema } from "../shared/forms";

export function directOpenapi<T extends { info: { version: string; description: string }; paths: object }>(document: T) {
  const paths: Record<string, any> = { ...document.paths };
  const param = (name: string, location = "path", required = true) => ({ name, in: location, required, schema: { type: "string" } });
  const bid = [param("boardId")], iid = [...bid, param("itemId")];
  const response = { description: "Resultado; listas usam items e nextPageToken", content: { "application/json": { schema: { type: "object" } } } };
  const operation = (operationId: string, summary: string, parameters: any[], input?: object, scope = "read") => ({
    operationId, summary, security: [{ connectorToken: [] }], parameters,
    description: `Exige ${scope}, o escopo do quadro e as permissões atuais da conta. Operações com write executam diretamente, sem proposta. Use PUT com ID próprio para repetições idempotentes.`,
    ...(input ? { requestBody: { required: true, content: { "application/json": { schema: input } } } } : {}),
    responses: Object.fromEntries(["200", "201", "400", "401", "403", "404", "409", "429"].map(status => [status, status.startsWith("2") ? response : { description: "Falha de autorização, validação, conflito ou limite" }])),
  });
  const write = (id: string, summary: string, params: any[], input?: object) => operation(id, summary, params, input, "read e write");
  const remove = (id: string, summary: string, params: any[]) => operation(id, summary, params, undefined, "read, write e delete");
  paths["/connector/permissions"] = { get: operation("getPermissions", "Consultar papel, escopos, alcance, confirmação e criação de quadros", []) };
  paths["/connector/overview"] = { get: operation("getOverview", "Contagens dos quadros autorizados sem ler itens; ready false exige preparação pela mesa. Até 100 quadros por página; seguir nextPageToken.", [param("pageToken", "query", false)]) };
  paths["/connector/overview"].get.description += " Retorna total, byStatus, overdue, dueIn7Days (hoje até +7 dias em São Paulo), withoutDue, stale (>168 horas sem atualização, não concluído), pendingProposals (pendentes não expiradas), updatedAt. Exclui itens arquivados/excluídos; prazos vencidos/a vencer excluem concluídos. Uma leitura de resumo por quadro. Sem notas, comentários ou anexos.";
  paths["/connector/boards/{boardId}/groups/rename"] = { patch: write("renameGroup", "Renomear grupo diretamente e registrar histórico. Sem write, usar proposeChange com action rename_group.", bid, {type:"object",additionalProperties:false,required:["group","newName"],properties:{group:{type:"string",minLength:1,maxLength:120},newName:{type:"string",minLength:1,maxLength:120}}}) };
  const boards = paths["/connector/boards"];
  boards.get.parameters = [param("pageToken", "query", false)];
  boards.get.summary = "Listar quadros autorizados; seguir nextPageToken quando houver";
  boards.post = write("createBoard", "Criar quadro; exige mesa e boardScope all", [], z.toJSONSchema(boardInput));
  paths["/connector/boards/{boardId}"] = {
    get: operation("getBoard", "Ler configuração, colunas, grupos e permissões", bid),
    put: write("saveBoard", "Salvar quadro; criação exige mesa e boardScope all", bid, z.toJSONSchema(boardInput)),
    patch: write("updateBoard", "Alterar configuração, grupos e colunas", bid, z.toJSONSchema(boardInput.partial())),
    delete: remove("deleteBoard", "Excluir quadro por arquivamento; dados ficam disponíveis para restauração", bid),
  };
  paths["/connector/boards/{boardId}/items"].post = write("createItem", "Criar item diretamente", bid, z.toJSONSchema(itemInput));
  Object.assign(paths["/connector/boards/{boardId}/items/{itemId}"], {
    put: write("saveItem", "Salvar item diretamente", iid, z.toJSONSchema(itemInput)),
    patch: write("updateItem", "Atualizar item; values é mesclado às colunas existentes", [...iid, { ...param("If-Match", "header", false), description: "updatedAt esperado para rejeitar edições concorrentes" }], z.toJSONSchema(itemInput.partial())),
    delete: remove("deleteItem", "Mover item para a lixeira", iid),
  });
  const schemas: Record<string, object> = {
    finance: z.toJSONSchema(financeInput),
    templates: { type: "object", required: ["itemId", "name"], properties: { itemId: { type: "string" }, name: { type: "string" } } },
    comments: { type: "object", required: ["itemId", "text"], properties: { itemId: { type: "string" }, text: { type: "string", maxLength: 10000 } } },
    documents: { type: "object", required: ["title", "content"], properties: { title: { type: "string" }, content: { type: "string", description: "Estado Yjs base64 compatível com o editor Farol" } } },
    automations: { type: "object", required: ["name", "trigger", "condition", "action", "value", "enabled"], properties: { name: { type: "string" }, trigger: { enum: ["created", "status", "overdue"] }, condition: { type: "string" }, action: { enum: ["notify", "status"] }, value: { type: "string" }, enabled: { type: "boolean" } } },
  };
  for (const kind of ["comments", "documents", "automations", "templates", "activities", "attachments", "finance"]) {
    const collection = `/connector/boards/{boardId}/${kind}`, params = [...bid, param("recordId")];
    paths[collection] = { get: operation("list_" + kind, `Listar ${kind}; seguir nextPageToken. Financeiro restrito à mesa.`, [...bid, param("pageToken", "query", false)]) };
    paths[collection + "/{recordId}"] = { get: operation("get_" + kind, `Consultar ${kind}`, params) };
    if (schemas[kind]) {
      paths[collection].post = write("create_" + kind, `Criar ${kind}`, bid, schemas[kind]);
      Object.assign(paths[collection + "/{recordId}"], {
        put: write("save_" + kind, `Salvar ${kind}`, params, schemas[kind]),
        patch: write("update_" + kind, `Atualizar ${kind}`, params, schemas[kind]),
        delete: remove("delete_" + kind, `Excluir ${kind}; lançamentos financeiros preservam registro de auditoria`, params),
      });
    }
  }
  paths["/connector/boards/{boardId}/items/{itemId}/files"] = { post: write("startFileUpload", "Iniciar upload privado de até 10 MB; enviar arquivo à uploadUrl e confirmar", iid, { type: "object", required: ["name", "size", "type"], properties: { name: { type: "string" }, size: { type: "integer", minimum: 1, maximum: 10485760 }, type: { type: "string" } } }) };
  paths["/connector/boards/{boardId}/items/{itemId}/files/{fileId}"] = { get: operation("downloadFile", "Gerar URL de download privado válido por 60 segundos", [...iid, param("fileId")]), delete: remove("deleteFile", "Excluir anexo privado", [...iid, param("fileId")]) };
  paths["/connector/boards/{boardId}/items/{itemId}/files/{fileId}/complete"] = { post: write("completeFileUpload", "Confirmar upload privado", [...iid, param("fileId")], { type: "object" }) };
  const optionParams = [...bid, param("columnId"), param("optionId")];
  paths["/connector/boards/{boardId}/form"] = {
    get: operation("getPublicForm", "Ler formulário, contagem e link; export=csv retorna CSV no campo csv", [...bid, param("export", "query", false)]),
    post: write("savePublicForm", "Configurar formulário público ou regenerar link", bid, { type: "object", properties: { config: z.toJSONSchema(publicFormSchema), regenerate: { type: "boolean" } } }),
    delete: remove("revokePublicForm", "Revogar link sem perder respostas anteriores", bid),
  };
  for (const kind of ["comments", "activities", "attachments"]) paths[`/connector/boards/{boardId}/items/{itemId}/${kind}`] = { get: operation("item_" + kind, `Paginar ${kind} de um item; seguir next com cursor`, [...iid, param("cursor", "query", false)]) };
  paths["/connector/boards/{boardId}/columns/{columnId}/options/{optionId}"] = {
    get: operation("getOptionImpact", "Contar itens/modelos afetados por opção", optionParams),
    post: write("changeOption", "Renomear/excluir opção atomicamente; ação delete exige scope delete", optionParams, { type: "object", required: ["action", "confirmedItems", "confirmedTemplates", "expectedUpdatedAt"], properties: { action: { enum: ["rename", "delete"] }, name: { type: "string" }, color: { type: "string" }, confirmedItems: { type: "integer" }, confirmedTemplates: { type: "integer" }, expectedUpdatedAt: { type: "string" } } }),
  };
  paths["/connector/marine/boards/{boardId}/templates/{templateId}/apply"] = { post: write("applyTemplate", "Criar item a partir de modelo", [...bid, param("templateId")], { type: "object", required: ["id", "name"], properties: { id: { type: "string" }, name: { type: "string" }, due: { type: "string" } } }) };
  paths["/connector/marine/boards/{boardId}/templates/{templateId}/recurrence"] = { put: write("setRecurrence", "Configurar recorrência de modelo", [...bid, param("templateId")], { type: "object", required: ["enabled", "frequency", "start", "owner"], properties: { enabled: { type: "boolean" }, frequency: { enum: ["weekly", "fortnightly", "monthly"] }, start: { type: "string", format: "date" }, owner: { type: "string" } } }) };
  const { paths: oldPaths, info: oldInfo, ...base } = document;
  return { ...base, info: { ...document.info, version: "1.2.0", description: "Consulte /connector/permissions primeiro. boardScope selected mantém os quadros fixos; all inclui quadros acessíveis atuais e futuros. propose gera propostas; write executa diretamente; delete permite exclusão. Criar quadros exige mesa e all. A conta e suas permissões são revalidadas em cada chamada. Nunca envie credenciais na URL." }, paths };
}
