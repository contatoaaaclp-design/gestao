import { directOpenapi } from "./openapi-direct";
import { trackingOpenapi } from "./openapi-tracking";
import { productivityOpenapi } from "./openapi-productivity";
export function openapi(origin: string) {
  const response = {
    description: "Resultado da operação",
    content: { "application/json": { schema: { type: "object" } } },
  };
  const error = {
    description: "Falha de autenticação, permissão, validação ou limite",
  };
  const security = [{ connectorToken: [] }];
  const parameter = (name: string, location = "path", required = true) => ({
    name,
    in: location,
    required,
    schema: { type: "string" },
  });
  const get = (
    operationId: string,
    summary: string,
    parameters: any[] = [],
  ) => ({
    operationId,
    summary,
    security,
    parameters,
    responses: { "200": response, "401": error, "403": error, "429": error },
  });
  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["boardId", "action", "payload", "idempotencyKey"],
    properties: {
      boardId: { type: "string" },
      itemId: {
        type: "string",
        description: "Obrigatório para update e comment",
      },
      action: { type: "string", enum: ["create", "update", "comment", "rename_group"] },
      idempotencyKey: {
        type: "string",
        minLength: 8,
        maxLength: 100,
        description:
          "Identificador estável reutilizado nas tentativas da mesma ação",
      },
      payload: {
        type: "object",
        properties: {
          group: { type: "string", description: "Nome atual do grupo para rename_group" },
          newName: { type: "string", minLength: 1, maxLength: 120, description: "Novo nome para rename_group; sem itemId" },
          name: { type: "string" },
          description: { type: "string" },
          status: {
            type: "string",
            enum: [
              "Não iniciado",
              "Em andamento",
              "Parado",
              "Bloqueado",
              "Feito",
            ],
          },
          priority: {
            type: "string",
            enum: ["Baixa", "Média", "Alta", "Urgente"],
          },
          owner: { type: "string" },
          responsiblePerson: { type:"string",description:"Nome da pessoa; não cria outra conta de login" },
          values: { type:"object",description:"Além de notes/link, aceita IDs de colunas select (nome), tags (string JSON de nomes) e currency (número BRL) e location (string JSON com name, address, latitude/longitude opcionais) do quadro autorizado. Opções são validadas e a escrita continua como proposta.",additionalProperties:{oneOf:[{type:"string"},{type:"number"}]},properties:{notes:{type:"string"},link:{type:"string",description:"URL HTTP/HTTPS ou vazio"}} },
          department: { type:"string",enum:["", "Mesa","Esportes","Eventos","Marketing","Sociocultural","Produtos"] },
          due: { type: "string", description: "AAAA-MM-DD" },
          text: { type: "string", description: "Texto do comentário" },
        },
      },
    },
  };
  const document = {
    openapi: "3.1.0",
    info: {
      title: "Farol — conector personalizado Muse",
      version: "1.0.0",
      description:
        "Use a credencial individual criada no Farol. Somente quadros autorizados ficam acessíveis. Escritas geram propostas que o usuário confirma na caixa de entrada. Nunca envie credenciais em parâmetros de URL.",
    },
    servers: [{ url: origin + "/api/v1" }],
    components: {
      securitySchemes: { connectorToken: { type: "http", scheme: "bearer" } },
    },
    paths: {
      "/connector/boards": {
        get: get("listBoards", "Listar quadros autorizados"),
      },
      "/connector/boards/{boardId}/items": {
        get: get(
          "listItems",
          "Consultar itens; seguir nextPageToken até encerrar",
          [parameter("boardId"), ...["pageToken","status","department","owner","dueBefore","dueAfter","overdue"].map(name=>parameter(name,"query",false))],
        ),
      },
      "/connector/boards/{boardId}/items/{itemId}": {
        get: get("getItem", "Ler detalhes de um item", [
          parameter("boardId"),
          parameter("itemId"),
        ]),
      },
      "/connector/proposals": {
        post: {
          operationId: "proposeChange",
          summary: "Propor alteração para confirmação no Farol em até sete dias",
          description: "Em quadros compartilhados, a diretoria de origem pode propor update com payload contendo somente department de outra diretoria. O destino confirma ou recusa no Farol; até a confirmação, o item permanece na origem. Alterações de outros campos continuam restritas à diretoria atual. Atas e Financeiro permanecem restritos à mesa.",
          security,
          requestBody: {
            required: true,
            content: { "application/json": { schema } },
          },
          responses: {
            "200": response,
            "201": response,
            "400": error,
            "401": error,
            "403": error,
          },
        },
      },
      "/connector/proposals/{proposalId}": {
        get: get("getProposal", "Consultar estado de uma proposta", [
          parameter("proposalId"),
        ]),
      },
    },
  };
  return productivityOpenapi(trackingOpenapi(directOpenapi(document)));
}
