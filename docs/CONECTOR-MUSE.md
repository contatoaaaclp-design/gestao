# Conector Muse — API 1.4.0

Referência conferida no código publicado `e367967` em 28/12/2026. Contrato executável: [OpenAPI publicado](https://farol.aaaclp.com/api/v1/openapi.json). Os caminhos abaixo têm prefixo `/api/v1`. Uso humano e propostas: [manual](GUIA-DO-GESTAO.md). Evidências: [VALIDACAO](VALIDACAO.md).

## Autorização

Configure o Custom Connector com autenticação Bearer, guardando a chave no armazenamento seguro. Consulte `GET /connector/permissions` antes de operar: nome, validade, alcance, escopos e aviso nos últimos 30 dias. Quadros selecionados são fixos; alcance `all` acompanha os quadros atualmente acessíveis, inclusive futuros. Conta, revogação e permissões são revalidadas em cada chamada. Tokens antigos não são ampliados automaticamente.

Novas credenciais de diretoria duram 365 dias e usam leitura/propostas. A mesa pode autorizar consulta, propostas, escrita direta sem exclusão ou acesso completo; `archive` é separado de `delete`. Só mesa com alcance dinâmico cria quadros. A escrita direta autorizada executa sem proposta; perfil de propostas exige confirmação humana. Aprovação, credenciais e ações Google exigem sessão do Farol. Gestão administrativa e fichas operacionais gerenciadas não se tornam editáveis pelo conector.

## Consulta e acompanhamento

| Operação | Uso e limite |
| --- | --- |
| `GET /connector/boards/{boardId}/search?q=...` | Busca de 2–120 caracteres em título, descrição e valores, sem distinção de acentos; filtros exatos `status`, `owner`, `department`. Inspeciona até 50 itens por página. Siga `nextPageToken` como `pageToken`, inclusive em página vazia |
| `GET /connector/boards/{boardId}/items/{itemId}/context` | Demanda e situação da Agenda, dez comentários por página e até 20 dependências. Use `comments.nextPageToken` como `commentsCursor`; `dependenciesTruncated` avisa excesso |
| `GET /connector/boards/{boardId}/people` e `/groups` | Pessoas ativas autorizadas com ID/nome e grupos disponíveis; use IDs reais ao atribuir |
| `GET /connector/overview` e `/connector/boards/{boardId}/summary` | Resumos materializados; `ready:false` exige preparação paginada pela mesa. Não use números parciais como total |
| `GET /connector/boards/{boardId}/events` | Feed de até 100 referências retidas por quadro; `cursor` ou `updated_since`, sem reconstrução ilimitada de histórico |
| `GET /connector/proposals` | Estado `pending`, `approved`, `rejected`, `expired` ou `all`, filtro `boardId`; `next` alimenta `cursor` mesmo após página vazia |
| `GET /connector/health` | Estado registrado das conexões e orientação, sem teste ao vivo do Google |

A busca por quadro não é índice global de texto integral. Registros operacionais gerenciados não são exportados como demandas comuns. Resumos e preparação têm seus custos em [QUOTAS](QUOTAS.md).

Consultas do conector podem usar cache privado de até 30 segundos, ETag/If-None-Match e 304; autenticação/acesso continuam revalidados. Cabeçalhos `X-Farol-Cache`, `X-Farol-Firestore-Requests` e `X-Farol-Poll-After` ajudam a interpretar a resposta. Uma URL reutilizada pode refletir o cache, mesmo depois de escrita por outra requisição.

## Propostas

Criação/edição exige escopo `propose`. Confira origem, antes/depois, versão e prazo de sete dias na Caixa de entrada. A aprovação retorna IDs, estado, existência do item, URLs e chave de idempotência; repetir devolve a mesma trilha, sem criar de novo. Credencial revogada/expirada ou conta suspensa impede confirmação. Transferência entre diretorias em compartilhado aceita somente `payload: { department: "Produtos" }` (ajuste o destino), com confirmação pelo destino ou mesa; não use lote para transferir.

## Lotes retomáveis

`POST /connector/boards/{boardId}/items/batch` (ou `/boards/{boardId}/items/batch` na sessão humana) exige escrita autorizada, inclusive para a prévia no conector. Envie `operationId` UUID, até 20 itens distintos `{itemId, updatedAt}`, `patch` e `apply`.

`apply:false` é o padrão e não grava. Campos de patch: `status`, `priority`, `owner`, `due`, `group`, `archived`, `values`. Não aceita exclusão, estrutura, transferência de diretoria ou reprogramação de dependências. Arquivar também exige escopo `archive` ou `delete`.

Na confirmação, **no máximo um item é gravado por chamada**; resultados são `ready`, `applied`, `pending` ou `failed`. Enquanto `hasMore:true`, repita o mesmo corpo/operationId até drenar as linhas pendentes. Sucessos e recibos são atômicos por item; não há transação única do lote. Corpo diferente exige outro ID, e versão alterada exige nova prévia. O replay revalida acesso e não repete efeitos dos sucessos. Pode faltar `updatedAt` no resultado recuperado, limitando desfazer. Alterações Google ficam para o scanner existente.

## Documentos em texto

`GET`/`PUT /connector/boards/{boardId}/documents/{documentId}/text` consulta/grava `{title,text}`, preservando o formato Yjs. UTF-8, até 100.000 caracteres de texto e corpo de até 250.000 bytes; Markdown permanece literal, sem renderizar HTML. Consultar exige `read`; gravar exige também `write` e gestão do quadro. Em documento existente, envie `If-Match` com `updatedAt`: ausência retorna 428, conflito 409. A rota Yjs anterior permanece compatível. Não substitui o conteúdo em conflito.

## Erros e repetição

Erros JSON preservam `error` e trazem `code`, `requestId`, `action`, `retryable`; validação mantém `details`. `X-Request-Id` identifica a requisição. 429/503 incluem `Retry-After`. A indicação de falha temporária não dispensa ID/corpo estáveis para repetir escrita. Não registre tokens nem conteúdo privado para diagnosticar erros. O controle de versão das rotas antigas continua conforme seu contrato; novas substituições textuais e edição de propostas exigem precondição.
