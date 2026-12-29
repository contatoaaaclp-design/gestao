> Arquivo morto: registro da época, sem valor de instrução atual. Recursos publicados e pendências estão em [STATUS](../STATUS.md); uso em [GUIA-DO-GESTAO](../GUIA-DO-GESTAO.md). A regra atual da Agenda está em [GOOGLE](../GOOGLE.md) e prevalece sobre a precedência antiga de responsável descrita aqui.

# Melhorias das diretorias — execução em 27/12/2026

Referência: `prompt-farol-melhorias-diretorias-26-12.md`, fornecido pelo usuário. Implementação local; este registro não declara publicação, envio ao GitHub ou homologação em produção.

## Prioridade zero e Fase 1 — entregas desta etapa

| Pedido | Entrega |
| --- | --- |
| Caixa de propostas pela API | `GET /connector/proposals?boardId=...&state=pending`. Inclui propostas de outras credenciais da mesma diretoria; retorna origem, idade, expiração, chave de idempotência e links. `state` também aceita `approved`, `rejected`, `expired`, `all`. Seguir `next` como `cursor`, inclusive depois de página vazia por filtros. |
| Pessoa e grupo | `GET /connector/boards/{boardId}/people` devolve somente `{id,name}` de pessoas ativas autorizadas. Itens incluem `ownerName`, preservando `owner`. `GET /connector/boards/{boardId}/groups` lista nomes e links. `group`, `priority`, `owner` e `due` são aceitos e validados nas propostas de criação/atualização. |
| Confirmação rastreável | A confirmação humana existente retorna `proposalId`, `itemId`, `state`, `itemExists`, URLs de quadro/grupo/item/proposta e `idempotencyKey`. Repetir a confirmação devolve a mesma trilha. Efeito e aprovação continuam no mesmo commit atômico. |
| Eventos | `GET /connector/boards/{boardId}/events?cursor=...`, ou `updated_since` ISO. Retém 100 referências por quadro no resumo já existente, sem nova coleção, varredura de itens ou gravação adicional por evento. Eventos de criação/edição/aprovação/recusa/expiração de propostas e alteração de itens. |
| Contagens | `GET /connector/boards/{boardId}/summary`, com agrupamentos por diretoria/responsável, status e faixas de prazo. `department` e `owner` são filtros alternativos. Inclui total, abertas, atrasadas, sem prazo, sem responsável e propostas pendentes. Usa o mesmo cálculo de `/connector/overview`. Fichas operacionais não contam como demandas nem são exportadas pelas rotas de itens do conector. |
| Resumo não preparado | `ready=false` traz motivo e a ação de preparação paginada da mesa. `readyAt=null` informa que depende dessa ação; não se inventa previsão. Resumos antigos precisam ser preparados para o esquema 2. |
| Credenciais | `/connector/permissions` mostra validade, nome, escopos, alcance e aviso nos últimos 30 dias. Novo escopo `archive`, separado de `delete`. Novas credenciais de diretoria duram 365 dias e permitem somente leitura/propostas; configurações refletem a regra. Contrato de tokens anteriores preservado. |
| Cache e saúde | Cache privado de até 30 segundos, ETag/If-None-Match e 304. Autenticação, revogação e acesso atual aos quadros são revalidados mesmo em cache. Cabeçalhos `X-Farol-Cache`, `X-Farol-Firestore-Requests`, `X-Farol-Poll-After`. Erros 429 têm Retry-After e orientação. `/connector/health` mostra conexão de Agenda/Drive e última sincronização real, sem e-mail/token. Itens incluem `calendarSync`, distinguindo alterações ainda pendentes. |
| Idempotência e duplicidade | Reenvio recupera a proposta; mesma chave com outra requisição é recusada. Impressão digital estável ignora ordem das propriedades. Propostas editadas preservam a identidade original. Aviso de título normalizado, mesmo responsável e prazo, usando os contadores materializados. Confirmação exige ciência explícita quando há possível duplicidade. |
| Edição e arquivamento | `PATCH /connector/proposals/{proposalId}` com `{payload:{...}}` e `If-Match` igual a `updatedAt`. Valida prazo/status/pessoa/grupo, acesso e validade; não renova os sete dias. Caixa de entrada também oferece edição. `action=archive`, `itemId` e payload vazio propõem arquivamento com confirmação humana. Diretor pode revisar demandas da própria diretoria em quadro compartilhado. |
| Links | `/app?board=...`, com `item`, `group` ou `proposal`, abre o destino correspondente. A caixa exibe a validade. Aprovação e rejeição continuam com feedback imediato e bloqueio de cliques concorrentes. |
| OpenAPI | Contrato atualizado para 1.3.0 com novas operações, campos, paginação, precondições, erros e regras de cache/feed. |

### Limites e pontos que não entraram nesta fase

- Foi escolhido feed incremental, não webhook: atende à alternativa solicitada sem infraestrutura ou serviço novo.
- Feed não reconstrói eventos anteriores à implantação. `resetRequired=true` exige recarregar itens/propostas e continuar do cursor devolvido. Expiração aparece imediatamente na consulta de propostas; o evento aparece quando o scanner existente persistir a expiração.
- Consulta de propostas é paginada por quadro (até 50 por página); não faz varredura global de diretorias a cada GET. `updated_since` é inclusivo; preferir o cursor para distinguir eventos com o mesmo horário.
- Sem polling agressivo: consumir o feed a cada 60 segundos; dobrar o intervalo em falha até 15 minutos, respeitar Retry-After e interromper em 401/403. A interface mantém o mecanismo de sinais existente.
- Cache é memória privada do isolate, limitado a 100 entradas. Não é cache público nem armazenamento de credenciais. Pode ser descartado entre execuções. Revalidação de autenticação/permissões continua consumindo as leituras necessárias.
- O cabeçalho de uso mede chamadas REST desta requisição, não documentos faturados, cota restante ou promessa de consumo zero. Leituras do feed são constantes por quadro e suas gravações reutilizam o resumo. Não houve medição de consumo em produção.
- Duplicidade é alerta por título normalizado (acentos, caixa e pontuação), responsável e prazo iguais. Não é busca semântica. Se o resumo não estiver pronto, a API avisa que a conferência precisa ser manual. Não se lista silenciosamente toda a coleção para procurar duplicados.
- Não se ativou rotação/revogação automática de credenciais existentes. Credenciais novas seguem a regra de um ano; expiração e revogação continuam sendo revalidadas em cada chamada.
- Próxima tentativa de integração é `null` quando não há tentativa automática agendada conhecida. Erros do vínculo continuam exigindo a ação indicada na Agenda do item; a API não simula uma sincronização.

### Como testar

1. Executar `npm test`, `npm run build` e `npm run check:worker`. Os testes de servidor usam banco/provedores simulados; não criam propostas na caixa real.
2. Executar `npx playwright test e2e/muse-access.spec.ts e2e/improvements.spec.ts e2e/feedback.spec.ts --workers=2`. Há verificações em desktop e celular, inclusive links, feedback e acessibilidade dos controles do Muse.
3. Em homologação com conta de diretoria, criar token read/propose de um ano. Confirmar que permissões exibem validade/quadros e que Financeiro/quadro de outra diretoria são recusados.
4. Consultar grupos/pessoas. Criar proposta com grupo, responsável ID e prazo; listar de uma segunda credencial da mesma diretoria. Editar com If-Match, tentar versão antiga e confirmar pela caixa. Conferir itemId, grupo, prazo e links na resposta e no GET da proposta. Repetir envio/confirmação sem gerar outro item.
5. Preparar resumos antigos pela mesa, pela opção existente em Configurações → Conector Muse. Cada clique processa até 50 documentos por quadro; repetir até ready=true, quando a cota permitir. Não houve backfill em produção nesta execução.
6. Guardar cursor do feed, criar/editar/aprovar/recusar proposta e consultar novamente; comparar summary/overview. Enviar If-None-Match, verificar 304 e revogar o token; a consulta seguinte deve ser recusada mesmo com cache quente.

Validação local: **238 testes unitários/de servidor aprovados**, build TypeScript/Vite e empacotamento do Worker aprovados; **40 verificações de interface aprovadas** (38 nos fluxos existentes e 2 no novo link de proposta, desktop/celular). Regras Firestore não foram modificadas. Testes mockados e demo não substituem homologação com contas reais.

## Fase 2 — decisão recebida e implementada localmente

A mesa decidiu: quadros compartilhados usam a Agenda da diretoria responsável; sem pessoa/diretoria definida e em itens da mesa (atas/financeiro), usar a Agenda da mesa. Se a diretoria estiver sem conexão válida, usar a mesa e mostrar o motivo no item. Troca de responsável migra o evento; a mesa não recebe cópia adicional.

Entraram:

- Roteamento da Agenda separado da regra do Drive; pessoa atribuída prevalece sobre diretoria antiga em quadro compartilhado. Mesa/atas/financeiro permanecem institucionais.
- Migração persistida: remover o evento anterior antes de criar o novo; IDs determinísticos, precondições, reserva por item e retomada após resposta perdida. Falha de remoção é visível e bloqueia uma segunda cópia.
- Confirmação de proposta com data autoriza e tenta o envio automaticamente, sem desfazer a demanda se o Google falhar. Estado `calendarSync` na confirmação, no item e no conector: destino pretendido, destino real, fallback, erro e próxima tentativa.
- Envio de itens antigos em lote explícito de até 20 demandas autorizadas. O lote apenas enfileira; o scanner existente envia. Não houve backfill nem alteração de agendas reais nesta execução.
- Mudanças de título/descrição/data/status/atribuição sincronizam. Concluir/arquivar/excluir/retirar data remove; reabrir usa novo ID. Remoção manual desliga o vínculo.
- Backoff em falhas temporárias até cinco tentativas; falhas de reconexão não entram em loop. Fallback na mesa é reavaliado após pelo menos 15 minutos, na passagem do scanner. A tela Integrações reflete sucesso, erro e próxima tentativa de operações reais do item.
- Lembretes nativos em um mês/15 dias/sete dias/um dia, usando o dia de São Paulo. Um mês é mês de calendário, com ajuste para seu último dia válido. Demandas sem prazo recebem cobrança semanal posterior. Demandas Bloqueadas/Paradas escalam à mesa a partir de dois dias de atraso, com motivo e próximo passo.
- Aviso no último dia de validade de proposta, sem renovar os sete dias. Reutiliza scanner e sinais existentes.
- Novas gravações operacionais têm diretoria derivada de quadro/pessoa/conta e `dueToDefine` explícito para prazo vazio. Responsável é escolhido por ID; nome livre antigo é preservado para conferência, sem criar novas pessoas. Acrescentados motivo do bloqueio e próximo passo no item. Dados antigos não foram reescritos em massa.

Não entraram mudanças de consentimento OAuth ou compartilhamento do Drive; os escopos existentes bastam. Não foi feita homologação com contas reais. Se a conta anterior perdeu autorização para remover um evento, é necessário reconectá-la antes de concluir a migração; o item sinaliza isso e não cria outra cópia. As visões locais de itens carregados não se tornam contagens globais: summary/overview continuam sendo a fonte materializada do conector; a unificação de outros painéis segue pendente.

Como testar: executar `npm test`, build e dry-run do Worker; `npx playwright test e2e/google.spec.ts e2e/muse-access.spec.ts e2e/marine.spec.ts e2e/feedback.spec.ts --workers=2`. `tests/calendar-routing.test.ts` cobre destino, ausência de conexão, refresh revogado, migração, falhas/respostas perdidas, concorrência, conclusão/reabertura, aprovação e lote. `tests/deadline-reminders.test.ts` cobre mês de calendário, escalação e avisos. Em homologação, conectar mesa e duas diretorias, confirmar item descartável no compartilhado, trocar sua atribuição e conferir um único evento; desconectar uma diretoria e conferir fallback/motivo. Nunca usar dados pessoais nesse ensaio.

Validação desta etapa: **260 testes unitários/de servidor aprovados** (36 arquivos), **40 verificações de interface aprovadas** nos quatro arquivos acima, em desktop/celular; TypeScript, build e dry-run do Worker aprovados. Também há teste de troca de responsável durante um envio em andamento: o envio antigo é interrompido e retomado na nova diretoria. Os testes acima não criaram/removeram eventos reais. A publicação e o commit implantado são registrados em STATUS.md e /api/v1/version; esta lista não substitui esses registros.

Na preparação da publicação, o teste com transporte REST real identificou que dimensões sem atribuição não podem ser chaves vazias em mapas do Firestore. O armazenamento passa a usar um prefixo reversível; a API mantém IDs e o filtro `owner=`. Revalidado no emulador: **15 testes de regras/transporte aprovados**, incluindo criação sem diretoria e sem responsável. Nenhuma regra de acesso foi flexibilizada. O deploy inicial foi bloqueado corretamente antes dessa correção.

## Fase 3 — parcialmente antecipada

Entraram permissões granulares, validade visível, aviso de expiração, cache/ETag, cabeçalhos e saúde da API. A Fase 2 também passou a refletir erros/retentativas reais da Agenda em Integrações. Auditoria por item, lixeira/restauração, exportação/backup e aviso de atualização do app já existem; não foram declarados como recursos novos. Rotação guiada completa segue pendente, assim como a conferência de cobertura integral da auditoria. Esta execução não declara as Fases 3–5 concluídas.

## Fase 4 — não executada nesta etapa

O projeto já possui revisão de atas com encaminhamentos, orçamento de eventos, dependências de tarefas, busca, filtros e fechamento semanal sob demanda. Isso não equivale a todas as melhorias solicitadas: faltam adequar encaminhamentos para propostas por diretoria, pauta/cobrança à secretária, aprovações gerais de gasto por item, contribuições entre diretorias, relatório semanal automático, limpeza controlada dos dados importados e sandbox de conector. Não se renomearam grupos ou itens reais durante esta execução. Prosseguir após a fase anterior e conferir as decisões institucionais existentes.

## Fase 5 — não executada nesta etapa

Já há colunas configuráveis, operações de produtos/eventos e fluxos institucionais; não se assume que cubram a lista completa. Ainda precisam de implementação/conferência: estados de publicação/arte de Marketing, calendário esportivo e conflitos, modelo de evento e contatos por órgão, comparação de cotações/arte aprovada/produção reversa/estoque por tamanho/recebimento, e modelos Socioculturais com bloqueio/próximo passo. Mantida a ordem das fases do pedido.
