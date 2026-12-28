export function trackingOpenapi<T extends { info: { version: string; description: string }; paths: Record<string, any>; components: object }>(document: T) {
  const string = { type: "string" }, nullable = { type: ["string", "null"] };
  const parameter = (name: string, location = "query", required = false) => ({ name, in: location, required, schema: string });
  const links = { boardUrl: string, itemUrl: nullable, groupUrl: nullable, proposalUrl: nullable };
  const proposal = { type: "object", properties: { id: string, proposalId: string, boardId: string, itemId: nullable,
    action: { enum: ["create", "update", "comment", "rename_group", "archive"] },
    state: { enum: ["pending", "approved", "rejected", "expired"] }, createdAt: { type: "string", format: "date-time" },
    updatedAt: { type: "string", format: "date-time" }, expiresAt: { type: "string", format: "date-time" },
    ageSeconds: { type: "integer", minimum: 0 }, idempotencyKey: string, itemExists: { type: "boolean" },
    origin: { type: "object", properties: { type: { const: "connector" }, name: string } }, payload: { type: "object" }, ...links } };
  const counts = { type: "object", properties: Object.fromEntries(["total", "open", "overdue", "withoutDue", "withoutOwner", "dueIn7Days", "stale", "pendingProposals"].map(name => [name, { type: "integer", minimum: 0 }])) };
  const success = (schema: object) => ({ description: "Resultado autorizado", content: { "application/json": { schema } }, headers: {
    ETag: { schema: string, description: "Reutilize em If-None-Match; cache privado por credencial por até 30 segundos." },
    "X-Farol-Firestore-Requests": { schema: { type: "integer" }, description: "Chamadas REST ao Firestore nesta requisição, incluindo autenticação; não é número de documentos faturados nem cota restante." },
    "X-Farol-Poll-After": { schema: { type: "integer" }, description: "Intervalo mínimo sugerido em segundos: 60. Dobre em falha até 900 e respeite Retry-After." },
  } });
  const get = (operationId: string, summary: string, parameters: object[], schema: object) => ({ operationId, summary,
    security: [{ connectorToken: [] }], parameters: [...parameters, parameter("If-None-Match", "header")],
    responses: { "200": success(schema), "304": { description: "Representação não mudou; sem corpo." },
      "400": { description: "Parâmetro inválido; corrija a solicitação." }, "401": { description: "Renove a credencial." },
      "403": { description: "Confira os quadros, escopos e a conta." }, "429": { description: "Aguarde Retry-After antes de tentar novamente.", headers: { "Retry-After": { schema: string } } } } });
  const paths = document.paths, board = [parameter("boardId", "path", true)];
  const proposals = paths["/connector/proposals"];
  proposals.get = get("listProposals", "Listar propostas do quadro, inclusive criadas por outras credenciais da diretoria. Seguir next mesmo em página vazia. Pendentes expiram após sete dias.",
    [parameter("boardId", "query", true), ...["department", "state", "cursor"].map(name => parameter(name))],
    { type: "object", properties: { proposals: { type: "array", items: proposal }, next: string, pollAfterSeconds: { const: 60 } } });
  proposals.get.description = "state: pending (padrão), approved, rejected, expired ou all. Páginas de até 50, ordenadas por ID; o cursor avança antes dos filtros. Não agrega nem varre todos os quadros. Não devolve tokenId ou IDs privados do autor/revisor.";
  const input = proposals.post.requestBody.content["application/json"].schema;
  input.properties.action.enum.push("archive");
  Object.assign(input.properties.payload.properties.group, { description: "Nome exato de um grupo devolvido por listGroups. Aplicado na confirmação de create/update; rename_group usa group e newName." });
  input.properties.payload.properties.owner.description = "ID retornado por listPeople; apenas pessoas ativas da diretoria com acesso. Vazio significa sem responsável.";
  input.properties.payload.properties.due.description = "AAAA-MM-DD ou string vazia para prazo a definir.";
  proposals.post.description = "archive exige itemId e payload vazio; gera proposta, sem arquivar diretamente. create/update aceitam group, priority, owner e due. Transferência entre diretorias: update mudando só department, proposto pela diretoria de origem; a diretoria de destino confirma na caixa dela. Reenvie a mesma chave para recuperar a proposta sem duplicar; não reutilize para outra operação. A confirmação é humana no Farol. duplicateWarning informa possíveis títulos normalizados com mesmo responsável/prazo; checked=false exige conferência manual do quadro.";
  proposals.post.responses["200"] = success(proposal);
  proposals.post.responses["201"] = success({ ...proposal, properties: { ...proposal.properties, duplicateWarning: { type: "object", properties: { checked: { type: "boolean" }, count: { type: "integer" }, message: nullable } } } });
  const target = paths["/connector/proposals/{proposalId}"];
  target.get.responses["200"] = success(proposal);
  target.patch = { operationId: "editProposal", summary: "Editar payload de proposta create/update pendente. Preserva ID, validade de sete dias, origem e idempotência.", security: [{ connectorToken: [] }],
    parameters: [parameter("proposalId", "path", true), parameter("If-Match", "header", true)],
    description: "If-Match contém updatedAt exato devolvido pela API. Exige propose e a mesma diretoria. payload é mesclado; prazo/status/responsável/grupo passam pela mesma validação da criação. 409 em edição concorrente ou expiração; 428 se faltar If-Match.",
    requestBody: { required: true, content: { "application/json": { schema: { type: "object", additionalProperties: false, required: ["payload"], properties: { payload: input.properties.payload } } } } },
    responses: { "200": success(proposal), "409": { description: "Recarregue a proposta ou crie outra se expirou." }, "428": { description: "Envie If-Match com updatedAt." } } };
  paths["/connector/boards/{boardId}/groups"] = { get: get("listGroups", "Listar grupos do quadro com URL canônica", board, { type: "object", properties: { boardId: string, groups: { type: "array", items: { type: "object", properties: { name: string, ...links } } } } }) };
  paths["/connector/boards/{boardId}/people"] = { get: get("listPeople", "Listar somente ID e nome de exibição das pessoas ativas da diretoria com acesso ao quadro", board, { type: "object", properties: { boardId: string, people: { type: "array", items: { type: "object", additionalProperties: false, properties: { id: string, name: string } } } } }) };
  paths["/connector/boards/{boardId}/events"] = { get: get("listChanges", "Feed incremental de itens e propostas, sem ler coleções de itens. Retém as últimas 100 mudanças por quadro.", [...board, parameter("cursor"), parameter("updated_since")],
    { type: "object", properties: { boardId: string, cursor: string, resetRequired: { type: "boolean" }, action: nullable,
      events: { type: "array", items: { type: "object", properties: { sequence: { type: "integer" }, type: { enum: ["item.changed", "proposal.created", "proposal.updated", "proposal.approved", "proposal.rejected", "proposal.expired", "proposal.removed"] }, at: { type: "string", format: "date-time" }, itemId: string, proposalId: string, state: string, ...links } } }, pollAfterSeconds: { const: 60 } } }) };
  paths["/connector/boards/{boardId}/events"].get.description = "Use cursor devolvido no feed para não perder eventos com mesma data. updated_since é ISO inclusivo (deduplique por sequence); cursor tem precedência. resetRequired exige recarregar itens/propostas e retomar do cursor atual. Mudanças anteriores à implantação não são reconstruídas. Expiração é imediata no GET da proposta e registrada no feed quando o scanner existente a persistir. Faça polling a cada 60s e aplique backoff em falhas.";
  paths["/connector/boards/{boardId}/summary"] = { get: get("getBoardSummary", "Contagens materializadas por quadro, diretoria, responsável, status e faixas de prazo", [...board, parameter("department"), parameter("owner")],
    { type: "object", properties: { boardId: string, ready: { type: "boolean" }, reason: string, readyAt: nullable, action: { type: "object" },
      ...counts.properties, byStatus: { type: "object" }, byDepartment: { type: "object", additionalProperties: counts }, byOwner: { type: "object", additionalProperties: counts } } }) };
  paths["/connector/boards/{boardId}/summary"].get.description = "Uma leitura de resumo; nenhuma consulta de itens. department e owner são filtros alternativos, não cruzados. ready=false nunca retorna zeros enganosos: action indica a preparação paginada da mesa e readyAt=null indica que depende dessa ação. Resumos anteriores à versão 2 devem ser preparados novamente. Mesmo cálculo de /connector/overview. Arquivados/excluídos não contam; overdue e dueIn7Days excluem concluídos.";
  paths["/connector/health"] = { get: get("getConnectorHealth", "Consultar conexão de Agenda/Drive, última sincronização real e ação de recuperação sem dados pessoais", [], { type: "object", properties: { service: string, authenticated: { type: "boolean" }, release: nullable, calendar: { type: "object" }, drive: { type: "object" } } }) };
  paths["/connector/permissions"].get.description += " credential contém name, createdAt e expiresAt; expiresSoon avisa nos últimos 30 dias. permissions separa read/propose/write/archive/delete. Credenciais novas de diretoria duram 365 dias e usam apenas read/propose; tokens existentes preservam o contrato para compatibilidade. archive permite arquivar via PATCH sem exclusão; delete legado também autoriza arquivamento.";
  const item = paths["/connector/boards/{boardId}/items/{itemId}"].get;
  item.description = "Retorna owner (ID preservado), ownerName (nome de exibição ou null), URLs canônicas e calendarSync. Registros operacionais com dados pessoais não são exportados por esta rota. A conta e as permissões do quadro são revalidadas inclusive no cache.";
  item.description += " calendarSync informa state, intendedDepartment, actualDepartment, fallbackReason, error, syncedAt, nextAttemptAt e action. Em quadro compartilhado, a pessoa atribuída determina a diretoria; sem pessoa, usa a diretoria explícita; sem ambas, Mesa. Atas/Financeiro ficam na Mesa. Diretoria sem conexão válida usa a Mesa com aviso; após reconectar, o scanner tenta migrar. Remoção do evento antigo é obrigatória antes de criar o novo. Proposta confirmada com prazo autoriza envio automático. dueToDefine=true torna explícito prazo vazio.";
  return { ...document, info: { ...document.info, version: "1.3.0" }, components: { ...document.components, schemas: { Proposal: proposal, SummaryCounts: counts } }, paths };
}
