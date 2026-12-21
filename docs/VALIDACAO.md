# Verificação da versão inicial

Atualização visual: identidade original roxa, página inicial, navegação e ícones PWA restaurados por solicitação do usuário. Os 22 testes de navegador e 12 testes PWA passaram; três combinações não aplicáveis foram ignoradas. Dados importados e permissões permanecem preservados.

## Adaptação Marine 2027 — 20/12/2026

- 45 testes de domínio/backend, 11 de Firestore/emulador (incluindo restauração em destino isolado vazio), 22 de navegador e 12 PWA aprovados; três combinações PWA não aplicáveis ignoradas.
- Testes de Marine cobrem financeiro inacessível para diretoria, edição por atribuição, credencial somente leitura, propostas pendentes com antes/depois, revogação e encaminhamento sem data presumida.
- HTTPS de produção conferido em desktop e celular: manifesto/service worker ativos, paleta correta, sem erros de execução. A instalação física e login das seis contas ainda precisam dos titulares.
- Importação real: 23 + 20 + 11 + 8 + 4 + 7 = 73 itens verificados. Segunda execução criou zero itens, verificou os 73 existentes e manteve `match: true` nos seis quadros.
- Três prazos 01/03/2027 removidos das demandas por confirmação do usuário e preservados nos originais da mesa. Campos financeiros da origem não foram copiados para células compartilhadas.
- Regras e código Marine publicados em Cloudflare/Firebase. Muse real, Google OAuth, Supabase e cotas automáticas têm pendências explícitas em [MARINE-2027.md](MARINE-2027.md).

## Histórico da base

Executada em 20/12/2026, sem credenciais ou dados reais da empresa.

- **29 testes de domínio e backend aprovados:** fórmulas, CSV, dependências, permissões, propostas do Muse, fila de automações, documentos colaborativos, horários de SLA e assinatura de webhooks.
- **10 testes no emulador Firestore aprovados:** isolamento por usuário/equipe, suspensão, metadados de anexos, bloqueio de escritas diretas e de acesso a segredos. Inclui gravação via REST, tipos de dados, consulta aninhada, agregação e precondições de concorrência.
- **18 testes e2e aprovados:** nove fluxos executados em desktop e em viewport de celular. Incluem criação/edição, persistência, arquivamento/restauração, relações/espelhamento, documentos, CSV e navegação pelos produtos.
- Compilação TypeScript/Vite aprovada e empacotamento do Worker validado sem publicação.
- Worker local: status e OpenAPI retornam corretamente; consulta privada sem credencial retorna HTTP 401.
- Auditoria npm do projeto sem vulnerabilidades conhecidas na instalação validada.

As últimas alterações visuais de apresentação das datas foram verificadas novamente nos dois tamanhos de tela.

## PWA — atualização de 20/12/2026

- 12 testes de produção aprovados em perfis Chromium de desktop, Android e iPhone: manifesto, dimensões de ícones, registro do service worker, instalação por clique, instruções Safari, reconexão e ausência de dados privados no cache.
- Três combinações de teste não se aplicam ao dispositivo: instalador automático no iPhone e instruções exclusivas de Safari nos outros dois perfis.
- Os 29 testes de domínio/backend e os 18 fluxos do site também passaram após a alteração. O empacotamento Cloudflare foi validado com os novos arquivos públicos.
- Instalação efetiva na tela inicial e comportamento no Safari precisam de confirmação em dispositivos reais após a publicação HTTPS.

Na entrega inicial, a publicação e as conexões reais ainda estavam pendentes. O progresso da configuração de produção está registrado abaixo. Testes locais e de emulador não comprovam fluxos com provedores reais.

## Configuração Firebase/Cloudflare — 20/12/2026

- TypeScript/Vite e os 12 testes PWA passaram com a configuração pública real do aplicativo Firebase; três combinações de dispositivo continuam não aplicáveis.
- Regras e índices publicados em `gestao-189af`; Google habilitado e domínio Workers autorizado.
- Autenticação, gravação, leitura e remoção de registro temporário verificadas com a conta de serviço de produção.
- Cloudflare recebeu o deploy e o cron. HTTPS verificado: `/` e `/app` retornam HTML 200, manifesto e service worker retornam os tipos esperados, `/api/v1/status` retorna JSON 200, quadros sem credencial retornam 401 e formulário inexistente retorna JSON 404. O primeiro administrador, login e operação completa pela interface ainda precisam de confirmação.
- Supabase, Gmail/Agenda, GitHub e Muse continuam sem validação real. Nenhuma compra ou ativação de plano pago foi realizada.

## Entrega sequencial — 21/12/2026

### Item 4 — backup (21/12/2026)

Regras Firestore: 11 testes aprovados em emulador na porta 8180.

Verificação local: 62 testes unitários aprovados (incluindo seis novos de backup), 22 e2e aprovados, 12 PWA aprovados e três ignorados por perfil, build e dry-run Worker aprovados. Testes novos cobrem backup gerado → restauração em destino vazio com 205 itens, retenção de três cópias, retomada, recusa de acesso e remoção de segredos. A porta 8080 está ocupada por outro aplicativo; testes de regras usam porta alternativa via FIRESTORE_EMULATOR_HOST.

Pendências reais: confirmar bucket privado Supabase e permissões da mesa/diretorias; observar cron e cotas/CPU; gerar/baixar cópia; simular aviso de 35 dias; restaurar em projeto institucional vazio, revalidar Firebase Auth e baixar anexo copiado separadamente; guardar JSON no Drive institucional. Nada validado em produção.

### Item 5 — troca de gestão (21/12/2026)

65 testes unitários, 11 de regras Firestore e 22 e2e aprovados; PWA: 12 aprovados e três ignorados por perfil; build e dry-run Worker aprovados. Novos testes verificam seis etapas, retomada em lotes com 25 tokens, auditoria, suspensão, convites, arquivo em leitura, cópia de 14 abertos sem o concluído e recusa de auto-suspensão/perfil institucional indevido. Arquivos: worker/handover.ts, src/HandoverSettings.tsx, roteamento, Settings/App, modelo/permissões, bloqueios de escrita automática, testes e documentação.

Validar manualmente em homologação com contas reais: plano completo, retomada em outra sessão, consentimento da mesa sobre contas suspensas, convite e reativação, consulta de arquivo sem escrita, itens/permissões/datas do novo ano, tokens revogados e novos tokens após concluir. Conferir titularidade institucional nos cinco serviços externos conforme TROCA-DE-GESTAO.md. Nenhum procedimento de passagem foi executado em produção.

### Item 6 — notificações (21/12/2026)

72 testes unitários, 11 de regras Firestore e 22 e2e aprovados; 12 PWA aprovados, três ignorados por perfil; build e dry-run Worker aprovados. Novos testes cobrem destinatários por diretoria, expiração com histórico/aviso atômicos, limite exato de sete dias, três distâncias de prazo e deduplicação diária, rejeição com autoria/data e recusa de endpoint Push externo ou conta sem acesso. Arquivos: operações/roteamento/agendador, proposal-notifications.ts, push.ts, PushSettings.tsx, modelo, regras, SW, dependência, testes e documentos.

Pendente: configurar VAPID institucional e comprovar entrega/recusa/desativação em dispositivos reais; verificar propostas e contadores com mesa e diretoria dona, expiração e datas de prazos; medir cron/cotas gratuitas. O ambiente local usa Node 22.23.2, abaixo do requisito Node 24.12 de package.json; repetir CI em Node 24 antes de publicar. Sem validação de produção.

### Item 7 — Financeiro (21/12/2026)

Observação PWA: na primeira rodada, o cenário de reconexão no perfil iPhone falhou ao aguardar a tela offline. A repetição isolada e a repetição completa passaram (12 aprovados, três ignorados), sem alteração de código. A instabilidade inicial fica registrada.

74 unitários, 11 de regras Firestore, 22 e2e e 12 PWA aprovados (três PWA ignorados por perfil); build e dry-run Worker aprovados. Testes de Financeiro cobrem centavos, formato pt-BR, validação de valor, autoria no servidor, bloqueio de diretoria/conector/escrita em arquivo e backup/restauração de lançamentos. Arquivos: shared/finance.ts, worker/finance.ts, src/Finance.tsx, roteamento App/API, regras, allowlists de exportação/restauração e testes.

Validar com tesoureira/mesa reais: entradas/saídas, saldo versus registros oficiais, totais mensais, filtros/CSV com acentos, comprovantes privados, carga paginada, recusa de leitura por diretoria e token Muse sem autorização explícita. Não há migração automática de tarefas antigas para lançamentos, alteração bancária nem dados reais criados por esta implementação. Sem validação de produção.

### Item 8 — deploy (21/12/2026)

75 unitários, 11 de regras, 22 e2e e 12 PWA aprovados (três ignorados); build e dry-run aprovados. Nova verificação garante que a versão pública não retorna segredos e usa no-store. Arquivos: workflow CI, scripts/release.mjs, src/About.tsx/Settings, endpoint público de versão, metadados de build, .gitignore e documentos. O registro em STATUS só é produzido após sucesso do comando de deploy, como PR documental e artefato.

Pendências institucionais: configurar segredos Cloudflare, ambiente production restrito à main, aprovadores/proteção de branch conforme disponibilidade do plano e permissão para Actions abrir o PR de STATUS. Executar uma publicação real e comparar commit/data da tela Sobre e STATUS; validar contas/permissões/Muse/PWA em produção. Nenhuma publicação nem configuração remota foi feita neste trabalho.

### Item 9 — busca global (21/12/2026)

76 unitários, 11 de regras, 22 e2e e 12 PWA aprovados (três ignorados); build e dry-run aprovados. Teste novo percorre páginas entre quadros, normaliza acentos e garante que a subcoleção Financeiro não é lida para diretoria. Arquivos: worker/discovery.ts, src/GlobalSearch.tsx, rotas API/App, tests/discovery.test.ts e documentos. Consulta usa páginas de 100 registros, com uma subcoleção por chamada e cancelamento lógico ao alterar o termo.

Validar manualmente busca de itens fora do primeiro lote, em outro quadro e no arquivo histórico, com mesa e cinco diretorias reais; confirmar que Financeiro e quadros restritos não vazam nomes/notas. Medir leituras e tempo no volume real. Sem validação de produção.

### Item 10 — calendário consolidado (21/12/2026)

77 unitários, 11 de regras, 22 e2e e 12 PWA aprovados (três ignorados); build e dry-run aprovados. Novo teste verifica prazo/reunião, filtro por diretoria e exclusão de registros apagados/sem data. Arquivos: src/ConsolidatedCalendar.tsx, exportação da visualização Calendar já existente, API de consulta compartilhada com a busca, navegação, testes e documentos.

Conferir em contas reais datas de vários quadros, reuniões, navegação entre meses, filtro de diretoria e ausência de dados restritos/arquivados. A tela não consulta eventos particulares do Google; mostra datas registradas no Farol. Sem validação de produção.

### Item 11 — tarefas recorrentes (21/12/2026)

79 unitários, 11 de regras, 22 e2e e 12 PWA aprovados (três ignorados); build e dry-run aprovados. Novos testes cobrem frequência semanal/quinzenal, fevereiro comum/bissexto, retorno ao dia âncora e repetição de checkpoint sem duplicação. Geração grava ocorrência, próxima data, atividade e evento de automação atomicamente. Arquivos: shared/recurrence.ts, worker/recurrence.ts, src/RecurrenceControls.tsx, modelos Marine existentes, cron/rotas, testes e documentos.

Validar manualmente configurar/pausar/reconfigurar modelos com mesa e diretoria dona, geração pelo cron real, mudança de mês, responsável suspenso, criador sem permissão e arquivamento anual. Confirmar que uma execução repetida não duplica registros e que o volume permanece nas cotas gratuitas. Sem validação de produção.

### Item 12 — módulos na navegação (21/12/2026)

Suíte PWA completa após a correção: 12 aprovados, três ignorados por perfil.

80 unitários, 11 de regras e 22 e2e aprovados; build e dry-run aprovados. Teste novo verifica padrão somente work e recusa de alteração por membro, com autoria da configuração administrativa. Arquivos: worker/navigation.ts, src/NavigationSettings.tsx, navegação/Configurações, exportação de organization, teste e documentos.

A instabilidade offline voltou no PWA: a navegação retornou HTML normal no trace durante modo offline. O SW agora verifica offline explicitamente e usa no-store na navegação, evitando recorrer ao cache HTTP privado. O cenário passou nove vezes (três em cada perfil); A suíte completa posterior passou (12 aprovados, três ignorados). A correção preserva o cache exclusivo dos recursos públicos de instalação.

Validar com contas reais que a preferência da mesa persiste em outra sessão, que diretoria não altera a configuração, que os módulos ocultos saem da navegação e que os dados/código permanecem. Conferir funcionamento offline em aparelhos reais. Sem validação de produção.

### Item 13 — acessibilidade (21/12/2026)

24 auditorias axe aprovadas (12 telas em desktop/celular), com 24 relatórios JSON persistidos e zero violações críticas na rodada final. Corrigidos dois botões sem nome no layout móvel (busca e recolher/expandir navegação). 80 unitários, 11 de regras, 22 e2e e 12 PWA aprovados (três ignorados); build e dry-run aprovados. Arquivos: a11y-tests/screens.spec.ts, playwright.a11y.config.ts, script/dependência de teste, CI/artefatos, aria-labels em App.tsx e documentos. Os arquivos novos foram formatados para facilitar manutenção, sem reformatar os arquivos locais preexistentes do usuário.

Verificação manual necessária: teclado, foco, zoom e leitores de tela; telas autenticadas de backup/passagem/Push e formulário financeiro com contas reais. Achados não críticos permanecem nos relatórios. Os testes automáticos não declaram conformidade integral nem validação em produção.

### Item 14 — Dependabot e conferência final (21/12/2026)

Dependabot configurado para npm e GitHub Actions às segundas-feiras, 09h de São Paulo, com até cinco PRs por ecossistema e sem merge automático. Sintaxe dos dois YAMLs verificada com parser; conferidos gate de main, dependência do job de testes e inclusão da auditoria axe. Arquivos: .github/dependabot.yml, README.md, STATUS.md, MARINE-2027.md e este registro.

Rodada final: 81 unitários, 11 de regras Firestore, 22 e2e, 12 PWA e 24 auditorias axe aprovados; três cenários PWA ignorados por perfil. Build, dry-run do Worker e git diff --check aprovados. A conferência final acrescentou proteção contra repetição automática de backups acima do limite gratuito, com teste de pausa/reinício manual, e lembrete global para a mesa. Documentação organizada por item e preservadas as alterações locais anteriores.

Pendências reais: ativar/conferir Dependabot e suas permissões no GitHub institucional; revisar o primeiro PR real; configurar variáveis públicas Firebase, segredos Cloudflare/VAPID, proteção de main e ambiente production; executar CI/publicação real e todos os critérios manuais por item acima com mesa/diretorias. Não houve publicação, alteração de contas reais, suspensão de usuários reais ou declaração de validação em produção nesta sessão.

Conferência adicional com Node **24.24.0**, compatível com o requisito do projeto: 81 unitários e 11 testes de regras aprovados, TypeScript sem erros, build e dry-run do Worker aprovados. Isso complementa os testes anteriores executados pelo comando padrão Node 22 da máquina; a execução remota da CI e a validação com contas reais continuam pendentes.

## Preparação da publicação autorizada — 21/12/2026

Cloudflare autenticada como contato.aaaclp@gmail.com; Firebase usa explicitamente a mesma conta institucional no projeto gestao-189af, sem alterar a conta padrão do CLI. Bucket gestao confirmado privado. Backup pré-deploy salvo fora da infraestrutura publicada em artifacts/predeploy-backup-2026-12-21T04-55-57.313Z.json: 12 quadros, 73 itens, 92.863 bytes, sem credenciais. Guardar também no Drive institucional.

Chaves VAPID geradas por ferramenta estabelecida e cadastradas somente como segredos do Worker, sem valores em Git/logs. Cópia local em .wrangler/vapid-secrets.json (ignorada pelo Git) deve ir ao cofre institucional. Regras Firestore publicadas pela conta institucional após 11 testes aprovados no emulador. O registro de publicação foi corrigido/testado para identificadores Git SHA-1 e SHA-256: 83 testes unitários aprovados com Node 24.

O repositório remoto não possui variáveis/segredos Actions de deploy cadastrados. Esta publicação segue o fallback manual documentado; configurar as credenciais institucionais e as proteções da CI permanece necessário. A validação funcional com login das contas reais da mesa e diretorias continua pendente.

## Publicação realizada — 21/12/2026

- Aplicativo: https://farol.aaaclp.com.
- Commit publicado: `abae537c8e9d9b110805c69d298f744fd7ec4f289a43effc592cee8bd55c937a`, sincronizado em main no GitHub antes do deploy.
- Início da publicação: 2026-12-21T05:03:40.369Z (02h03 de São Paulo).
- Versão Cloudflare: `6f97d021-43f3-42f4-8a05-4376a40a35ed`, conta contato.aaaclp@gmail.com; rotas Farol/domínio antigo e cron publicados.
- Regras Firestore: publicadas no projeto gestao-189af com a conta institucional, após 11 testes em emulador. Unitários: 83 aprovados com Node 24.24.0. Antes do deploy, e2e: 22; PWA: 12 aprovados e três ignorados; axe: 24 aprovados; build aprovado.
- Conferência HTTP em produção: /api/v1/version e /version.json correspondem ao commit; /status configurado; cinco endpoints Muse presentes no OpenAPI; backups, passagem, Financeiro e conector negam acesso anônimo com 401; manifesto e SW publicados; domínio antigo redireciona para Farol preservando caminho e consulta.
- Conferência Chromium no domínio real, sem login: página pública, demonstração, calendário consolidado e tela Sobre com o commit correto. Evidências locais: artifacts/published-verification.json e artifacts/published-about.png.

Essas verificações cobrem publicação, interfaces públicas/demonstração e proteção anônima. Não foram testados nesta sessão logins reais da mesa/diretorias, aprovação/expiração de propostas reais, entrega de Push a dispositivo real ou fluxo real de troca de gestão. Não há declaração de validação funcional completa de produção. O backup local e as chaves VAPID ignoradas pelo Git devem ser guardados no Drive/cofre institucional.

## Verificação do deploy automático — 21/12/2026

Confirmados os dois segredos Cloudflare e os quatro valores públicos Firebase no GitHub, sem exposição de valores secretos. As variáveis públicas conferem com a configuração publicada. Na execução 50732221134, todas as verificações passaram e o job deploy publicou o artefato na Cloudflare. O domínio confirmou o commit abae537c8e9d9b110805c69d298f744fd7ec4f289a43effc592cee8bd55c937a com publishedAt 2026-12-21T09:09:08Z.

A execução ficou vermelha somente na criação do PR documental: `GitHub Actions is not permitted to create or approve pull requests`. O arquivo STATUS foi gerado e guardado como artefato published-status antes da falha. A opção de permitir criação de PRs por Actions exige administrador do repositório; a credencial disponível nesta sessão tem escrita, mas não administração. Corrigido também o nome da branch de registro para incluir GITHUB_RUN_ATTEMPT, evitando conflito de push em nova tentativa. Isso não altera permissões nem habilita aprovação/merge automático.

Após o usuário salvar a permissão no GitHub, a execução [50767209858](https://github.com/contatoaaaclp-design/gestao/actions/runs/50767209858) terminou com check e deploy aprovados e criou o [PR #10](https://github.com/contatoaaaclp-design/gestao/pull/10). O fluxo automático completo foi confirmado; aprovação e merge continuam manuais.

## Hospedagem exclusiva na Cloudflare — 21/12/2026

Removidos adaptador, configuração, testes e guia de hospedagem obsoletos; removidos também os metadados locais e a exigência de segredo do agendador externo. O cron usa o evento scheduled do Worker. A configuração institucional permanece documentada no guia Cloudflare/Firebase. Conferência local: 79 testes unitários aprovados, configuração básica válida, TypeScript, build e dry-run do Worker aprovados. A validação funcional com contas reais continua pendente.
