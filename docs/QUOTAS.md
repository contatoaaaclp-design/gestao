# Consumo de leituras e cotas gratuitas

## Agenda e lembretes — 27/12/2026

A nova regra de Agenda reutiliza o scanner e os itens já carregados. Item sem vínculo ou vínculo sem mudança não consulta membros/Google novamente. Um fallback na mesa só volta a conferir a conexão da diretoria após pelo menos 15 minutos; falhas temporárias usam backoff e limite de tentativas. Não há varredura periódica adicional nem novo serviço pago.

Migrações reais exigem leituras de conta, validação do vínculo e gravações de reserva/estado. Esses custos não são zero. O scanner para após uma sincronização que consuma o orçamento, retomando o mesmo item para terminar os lembretes em outra rodada. Lotes de itens antigos só gravam a intenção, até 20 por ação; não fazem 20 sincronizações externas na mesma requisição.

Lembretes e escalações usam a passagem existente. IDs determinísticos, marcadores no cursor (até 250) e criação condicional evitam avisos repetidos. O aviso antes da expiração usa o scanner já existente e preserva o prazo original. Medição com contas e consumo reais continua necessária; testes locais não garantem o total faturado em produção.

## Conector: visão agregada e renomeação — 22/12/2026

`GET /api/v1/connector/overview` lê documentos privados `connectorOverviews/{boardId}`, mantidos atomicamente na gravação. Não lê itens, propostas, notas, comentários ou anexos. Conta/credencial e permissões atuais são verificadas em cada chamada. Alcance selected: **2 + 2B leituras** (credencial, membro, B quadros e B resumos); sete quadros custam até 16 leituras. Alcance all: **2 + P + B**, com P quadros na página e B autorizados não arquivados; os 12 quadros cabem numa chamada, até 26 leituras se todos autorizados. P é limitado a 100; seguir nextPageToken quando houver mais quadros. Consultas vazias/documentos ausentes têm cobrança mínima; não há cache de autorização ou polling novo.

Resumo inclui itens não arquivados/excluídos, totais por status e sem prazo (inclusive concluídos); vencidos e vencendo entre hoje e +7 dias, inclusivos em São Paulo, excluem concluídos. Parados: não concluídos cuja última atualização ocorreu há mais de 168 horas. Pendentes: propostas em estado pending com menos de sete dias. Buckets de datas permitem mudar essas contagens com a passagem do tempo sem cron ou leitura adicional. Timestamp ausente não é inventado nem tratado como prova de item parado. updatedAt reflete a última gravação de quadro/item/proposta conhecida pelo resumo, sem dados pessoais.

Preparação dos dados anteriores: somente mesa, em Configurações → Conector Muse → **Preparar próxima página dos resumos**, após a cota liberar. Cada clique solicita uma página por quadro; cada POST `/boards/{id}/connector-overview/prepare` lê no máximo 50 itens **ou** 50 propostas filtradas pelo boardId, mais membro, quadro e resumo: até **53 leituras e uma gravação**, por quadro ainda pendente. Quadros prontos custam três leituras e nenhuma gravação nesse POST. Propostas de outros quadros não são percorridas. Número de páginas sem conflitos: floor(itens/50)+1 + floor(propostas do quadro/50)+1. Não há backfill automático no deploy, GET, cron ou listener. Uma alteração concorrente invalida a preparação e exige reinício explícito; conflito de versão retorna 409 sem publicar contagens parciais. Resumo ausente/incompleto retorna ready:false e não inclui números. Quadros novos começam prontos. Não executar a preparação enquanto houver erro de cota.

Manutenção: a fronteira DB cobre commit, set, remove e removeWithAudit usados por formulários, automações, restauração, itens e aprovação/expiração de propostas. Acrescenta por lote **D+B+G leituras**, onde D são documentos alterados de quadro/item/proposta, B quadros afetados e G guardas de quadro não incluídas originalmente na operação de itens; acrescenta B gravações de resumo e G guardas. Leituras via batchGet, até 200 caminhos por chamada; precondições de versão preservam atomicidade com os dados originais. Esse custo desloca trabalho da consulta para a escrita; não é redução universal de cota. Resumos têm teto de 100.000 bytes JSON UTF-8, para limitar tamanho/índices: se ultrapassado, a escrita de negócio continua, o resumo fica indisponível e a preparação recusa 422; nunca apresenta contagem truncada. Não são copiados ao backup; restauração em projeto vazio os recompõe pela escrita.

Renomear grupo: leitura sob demanda, filtrada pelo nome do grupo, com teto de 201 itens e 101 modelos para detectar excesso. Acima de 200 itens ou 100 modelos, responde 422 sem aplicar nada. No máximo 507 leituras no caminho direto normal sem retries: credencial/membro (2), acesso/versão do quadro (3), itens/modelos (300), versões dos itens/quadro no commit (201), resumo (1); páginas/consultas vazias têm mínimo de uma leitura. Uma gravação atômica atualiza quadro, itens, modelos, grupo de formulário e histórico; sujeita também ao limite de 10 MiB por commit do Firestore. A proposta adiciona as leituras já usadas pelo fluxo de limite de requisições, notificações e revalidação da origem. Não é um endpoint de varredura nem operação de exclusão. Não foram criados painel de cota, serviço pago ou outras otimizações de cota.

O plano gratuito do Firestore tem cotas compartilhadas pelo projeto; publicação de código não renova essas cotas. Nenhuma otimização garante consumo ilimitado. Referências: [cotas](https://firebase.google.com/docs/firestore/quotas) e [contabilização](https://firebase.google.com/docs/firestore/pricing).

## Caixa de entrada

O aplicativo usa `GET /api/v1/inbox`, que reúne propostas e notificações, consulta propostas pendentes uma vez e verifica os quadros necessários uma vez por requisição. Não há cache de autorização entre requisições: membro e permissões atuais continuam sendo verificados no servidor. As rotas antigas de propostas e notificações permanecem disponíveis.

Cada pessoa acompanha somente `inboxSignals/{uid}` em tempo real. O documento contém uma revisão aleatória, sem títulos, conteúdo ou IDs de propostas. Criação/expiração/aprovação/rejeição de proposta e criação/leitura de notificação gravam os sinais dos destinatários no mesmo commit da mudança. O cliente não pode escrever ou listar sinais, nem ler o de outra pessoa; a suspensão bloqueia também essa leitura. Os sinais são derivados e não precisam entrar nos backups: abrir uma sessão sempre consulta o conteúdo atual.

O cliente agrupa sinais próximos e mantém no máximo uma requisição em andamento. Sinais recebidos durante uma requisição ficam pendentes para a próxima. Abas ocultas e sem rede não consultam o conteúdo; a volta ao primeiro plano/rede atualiza a caixa. Uma consulta de segurança a cada 15 minutos cobre eventual perda do acompanhamento em tempo real. Permissões/perfil/estrutura dos quadros também provocam revalidação. Erro de cota interrompe novas tentativas automáticas até uma atualização explícita da sessão; falhas transitórias têm espera progressiva. Os listeners de itens/quadros continuam funcionando normalmente.

Uma aprovação ou leitura de notificação atualiza somente a caixa de entrada; não reinicia as assinaturas de membros, quadros e itens. O painel de backup acompanha trabalhos em andamento a cada minuto, mas consulta a cada 30 minutos quando ocioso e adia consultas em abas ocultas.

## Medição reproduzível

`tests/inbox.test.ts` usa 12 quadros, 7 propostas pendentes e 10 notificações no mesmo quadro. Incluindo a leitura de membro feita pela rota, cada atualização cai de 50 leituras no fluxo antigo para 19 no novo. O teste também verifica acesso revogado, propostas expiradas/resolvidas, isolamento de usuário, caixa vazia e limite de chamadas REST em caixas diversas.

`tests/visible-refresh.test.ts` simula uma hora sem mudanças, agrupamento de sinais, duas horas de aba oculta, falta/retorno de rede, sinal durante uma requisição e falhas transitórias/cota.

| Cenário de uma hora visível e sem mudanças | Fluxo antigo | Fluxo otimizado |
| --- | --- | --- |
| Consultas completas da caixa de entrada | 60 | 4 |
| Leituras REST estimadas no cenário acima | 3.000 | 76 |

Redução de aproximadamente 97,5% nesse componente e cenário. A estimativa não é uma medição de produção nem inclui leituras das regras, assinatura do sinal, outros componentes, ações de pessoas, consultas Muse ou ferramentas administrativas. Em uso ativo, mudanças reais continuam consumindo leituras. Cada destinatário passa a receber uma pequena gravação adicional de sinal por alteração; não há gravação periódica de sinais quando nada muda.

Os lotes e cursores do agendador, as precondições de gravação, a confirmação humana e os controles de acesso permanecem preservados. Consultas do Muse, buscas globais, reconexões e validações reais de produção também entram na franquia. Testes de regras são executados em emulador, sem consumir leituras de produção.

## Operação

Após publicar, salvar o trabalho e atualizar as abas abertas para encerrar o código antigo que consultava a cada minuto. Acompanhar a aba de uso do Firestore durante um dia representativo. Se a cota já tiver acabado, o código novo não a recupera; conferir a volta do acesso após liberação. Se houver crescimento relevante de usuários/dados, medir novamente antes de ampliar limites ou contratar planos. Não habilitar faturamento automaticamente.

## Melhorias — Fase 1, 22/12/2026

Estimativas por ação, além da autenticação de sessão existente. Leituras cobradas contam documentos, não apenas requisições REST; consultas vazias e regras também podem consumir leituras. Não são medições de produção.

| Funcionalidade | Leituras estimadas e limite | Gravações/atualização |
| --- | --- | --- |
| Preferências do painel | Uma leitura da preferência + metadados de até 1.000 quadros ao abrir/configurar; conteúdo somente no botão Atualizar | Uma gravação ao alterar configuração; zero polling |
| Widgets de conteúdo | Uma paginação de 100 por quadro selecionado, reutilizada por todos os seus widgets; até 1.000 itens, sem exibir agregação incompleta. Cada página revalida o quadro | Nenhuma escrita; zero listeners ou polling novos |
| Widget financeiro | Quadro + extrato; sem extrato, para. Com extrato, páginas de 100 lançamentos até 1.000, revalidação da mesa/quadro a cada página | Extrato manual grava versão latest e uma versão de histórico. Recebimento do Pix não é inferido |
| Receita de até três etapas | Leitura existente do item/regras/run; até quatro versões (item, criador, quadro, receita), até dois destinos/revisões e consulta de membros quando há aviso à mesa. Máximo de uma criação; dez regras por quadro. Ao atingir orçamento, evento/cursor fica para a próxima rodada | Um commit por receita com run, efeitos, histórico por etapa e sinais por destinatário. Sem cascata. O catálogo serializa configuração concorrente |
| Prévia de reprogramação | Quadro/revisão + menos de 1.000 itens versionados, somente ao mudar prazo. Confirmação relê e compara revisão | Um commit com predecessor, até 100 sucessores, históricos e revisão. Cancelamento: zero escritas |
| Localização | Zero consultas novas; usa valores e metadados já carregados | Salvamento normal de item/estrutura; mapa por link externo sem API |
| Link externo | Emissão: quadro. Listagem: quadro + página de até 100 configurações. Visita: lookup + visão + quadro + criador + até 100 itens/página; filtragem antes de responder | Emissão grava dois documentos; visita grava somente lastAccess com precondição; revogação grava a visão. Nenhuma consulta periódica. Não compartilha Financeiro |
| Offline | Zero leituras Firestore adicionais; reutiliza o resultado completo da assinatura existente do quadro aberto | Cache local de até cinco quadros, sem fila/escrita remota. Último acesso conhecido; limpar ao sair ou revogar acesso online |
| Backup | Listas existentes acrescentam guestViews, financeSnapshots e dashboardPreferences; páginas de 100 como no job atual | Sem segredos de links nem credenciais; sem migração de dados existentes |

Não houve sondagem de dados de produção durante a implementação para não pressionar a cota já esgotada. Regras server-only existentes cobrem as novas coleções; sem novos índices, listeners globais ou cron adicional. O intervalo de segurança da caixa de entrada continua em 15 minutos. Limites de tamanho do commit/Worker e de armazenamento local podem interromper a operação sem escrita parcial; isso deve ser medido com volume institucional antes de ampliar os tetos.

## Melhorias — Fase 2, 22/12/2026

| Funcionalidade | Leituras estimadas/limite | Escritas |
| --- | --- | --- |
| Extração da ata | Zero: texto analisado no navegador a partir da descrição já carregada ou colagem explícita. Não processa anexos por serviço externo | Zero até confirmar |
| Confirmar encaminhamentos | Ata/quadro/revisão + até cinco destinos/revisões e responsáveis distintos em cache durante a requisição. Até 30 ações e cinco quadros; menos de 50 chamadas REST no limite institucional de 20 membros | Um commit com itens, históricos, eventos de automação, revisão idempotente e revisões de quadros; nunca parcial |
| Resumo semanal | Abrir lê só um documento de último fechamento. Gerar pagina itens e histórico autorizado com 100 registros/página, no máximo 30 páginas no total (até 3.000 itens/eventos mais o registro adicional por página de histórico usado para detectar continuação). Cada página revalida quadro e sessão. Período do histórico: desde o corte escolhido ou sete dias atrás, o que for anterior | Nenhuma escrita para gerar/exportar. Fechar grava latest + um registro imutável com precondição. Zero polling/cron novo |
| Histórico mínimo | Sem leituras extras na edição, reprogramação ou receita; snapshots reutilizam dados existentes | Antes/depois mínimo no histórico que já seria gravado. Comentário acrescenta um histórico ao mesmo commit; formulário público acrescenta histórico e evento de automação no commit do envio. Não replica o conteúdo do comentário/ata nos outros quadros |
| Backup | Coleções por quadro meetingReviews e globais weeklyClosures/meetingActions incluídas no job paginado existente | Sem credenciais/lookup de links. Sem varrer ou reescrever atividades legadas |

Gerações do resumo são explícitas, não repetidas ao abrir a Visão geral, filtrar widgets ou alternar abas. Uma mudança durante a paginação pode exigir geração nova; nenhum resultado é anunciado como snapshot transacional global. O teto interrompe sem exibir resumo incompleto. A franquia já bloqueada não é renovada por este deploy e não foi sondada durante esses testes.

## Melhorias — Fase 3, 22/12/2026

| Funcionalidade | Leituras extras por ação | Escritas / limites |
| --- | --- | --- |
| Modo evento | Ao abrir/atualizar: páginas de 100, teto de 1.000 registros, com permissão revalidada. Editar: quadro + versão da ficha/índice e eventual resposta de origem | Ficha + índice seguro + histórico num commit. Sem nome/documento de motorista no índice compartilhado |
| QR e câmera | Gerar imagem/ler pixels: zero leituras Firestore, tudo local. Emitir: quadro/ficha; validar: quadro + hash + ficha; sem busca de outras delegações | Emitir/regenerar grava ficha e hash; credenciar grava ficha/histórico apenas na primeira confirmação. Revogar limpa referência com precondição. Câmera processa quadros localmente, sem polling HTTP |
| Produtos | Abrir/atualizar: variantes e pedidos em páginas de 100, até 1.000 por coleção + configuração Pix. Confirmar pagamento: quadro + pedido + variante + índice | Commit único de estoque/pedido/históricos/índice; repetição não baixa de novo. Ajuste de contagem só por pessoa e com motivo. Sem listener próprio |
| Orçamento | Reutiliza os lançamentos já carregados pelo Financeiro; só pagina previsões (100/página, até 1.000). Não abre outra leitura do ledger | Previsão em commit com precondição; vínculo lê somente o quadro/item escolhido |
| CSV Cora | Arquivo e mapeamento locais. Prévia/confirmar: quadro + configuração da conta + batchGet dos até 200 IDs calculados. Não varre a coleção financeira para detectar duplicados | Prévia: zero escritas. Confirmar: somente novos lançamentos + auditoria e configuração inicial da conta. Conflito exige nova prévia; IDs duplicados não são regravados |
| Conciliação/vínculo | Quadro/lançamento e, se informado, quadro/item de origem | Somente campos revisados e histórico no mesmo commit; sem alterar valor/data bancária original |
| Cache financeiro/controle de conta | Zero leituras novas: usa a carga completa existente. Sem comprovantes, URLs privadas ou credenciais; cache de até cinco quadros continua valendo | Somente armazenamento local e limpeza; requisição pendente não repovoa cache depois do logout. Sem fila de escrita |
| Backup | Mesma paginação/cron: eventRecords/eventBadges/productVariants/productOrders/productSettings/budgets/bankImportSettings. Hashes de QR não são credenciais de conta nem concedem acesso sem sessão | Sem código bruto do QR, segredo de conector ou nova migração. Exportação das fichas do evento restringe perfis também na API genérica |

Estimativas não incluem regras/autenticação e o custo existente dos listeners de itens: cada alteração de índice acrescenta o documento correspondente aos observadores autorizados do quadro aberto. Nenhum polling foi acrescentado. QR/câmera usam dependências gratuitas locais e os frames nunca são enviados. Limites de 1.000/200 interrompem operações sem apresentar totais parciais. Foram usados emulador e dados sintéticos; cota e CSV bancário reais continuam pendentes de conferência.

## Melhorias — Fase 4, 22/12/2026

| Funcionalidade | Leituras adicionais | Escritas e limites |
| --- | --- | --- |
| Patrimônio | Só ao abrir/atualizar: páginas de 100, teto 1.000 sem lista parcial. QR acessa somente quadro/ficha por ID e sessão, sem buscar inventário inteiro | Ficha + índice + histórico em commit versionado; até 200 movimentos por ficha e teto serializado de 750 KB, recusado antes do commit. Exportar preserva histórico; sem exclusão/reuso |
| Ofício | Lista manual paginada 100/1.000; edição lê quadro, versão da ficha/índice, membro do lembrete se escolhido; criação acrescenta 1 contador anual | Um commit ficha + contador + índice/histórico. Precondição evita duplicação concorrente. Conferir contador: 1 leitura/1 escrita somente após ação da mesa; nunca diminui |
| PDF/QR local | Zero Firestore para desenhar: usa ficha já carregada e dois logos estáticos locais. Bibliotecas gratuitas carregadas sob demanda | Nenhuma escrita, envio, serviço ou chave. PDF não fica automaticamente em bucket público |
| Lembrete de resposta | Reutiliza scanner paginado de itens existente e deduplicação por dia; índices de ofício ficam no mesmo lote de 25, sem nova consulta global/cron. Conta escolhida é revalidada | Notificação somente 3 dias antes/no dia/1 dia depois, nunca em nome de responsável presumido. Respondido/cancelado/rascunho não tem prazo ativo de lembrete |
| Memória de evento | Ao abrir: quadro + 1 retrospectiva. Salvar: versão da ficha/índice, eventual item de anexos; encerrar acrescenta versão do quadro | Commit ficha + índice/histórico e quadro somente no encerramento confirmado. Busca usa índice no paginador existente, inclusive arquivo; não lê arquivos ou Financeiro adicionalmente |
| Backup | Mesma rotina paginada, acrescenta materials/offices/retrospective por quadro e officeCounters global | Sem credenciais, cópia pública de anexo, backfill ou migração dos registros legados. Restauração só em destino vazio |

Sem listener próprio, polling ou varredura ao abrir um quadro: painel institucional inicia fechado. Índice modifica um documento do listener já existente do quadro autorizado, além de uma atividade. Números históricos anteriores ao Farol exigem conferência humana antes de configurar contador; não se infere o número pelos PDFs. Leituras estimadas excluem autenticação/regras e custos preexistentes. Cota real e confirmação de notificações institucionais não foram testadas; nenhuma ampliação de franquia ou plano foi contratada.

Publicação final da Fase 4: commit ee7db880c687ba6eda3812f9f93ce6bfb530167ff9e328ac3db25d888589c7a6, pipeline 51225928415 aprovado, 22/12/2026 23h18 SP. Smoke utilizou somente recursos públicos e rotas sem credencial (negadas), sem novas leituras autenticadas de negócio. Estimativas permanecem estimativas: nenhum teste de carga ou medição de consumo faturado real foi feito, nenhum limite pago foi habilitado. Homologação e conferência da cota institucional continuam pendentes.
