# Verificação da versão inicial

## Dependências consolidadas sobre a main atual — 28/12/2026

Branch `chore/deps-consolidar-28-12` criada de `origin/main` em `73d58e6`, posterior à publicação `964fcdd`, sem usar branches antigas como base. Atualizações diretas limitadas a:

| Pacote | Versão final | Origem |
| --- | --- | --- |
| `typescript` | `7.1.2` | #35 |
| `@types/node` | `26.6.12` | #35 |
| `@cloudflare/workers-types` | `5.20261223.1` | #39, substitui a versão menor de #35 |
| `@vitejs/plugin-react` | `6.4.0` | #38 |
| `vite` | `8.4.6` | #38 |
| `lucide-react` | `1.96.0` | #40 |
| `wrangler` | `4.177.0` | #41 |

Versões fixadas no manifesto e lockfile regenerado com npm **10.9.8**, incluindo conferência em **Node 24.12.0**. Demais dependências diretas preservadas; diferenças transitivas decorrem dos pacotes atualizados, incluindo compilador nativo TypeScript, Rolldown e workerd/Miniflare. `npm ls --all` terminou com código zero e a auditoria de produção não encontrou vulnerabilidades conhecidas.

**Compatibilidade:** Vite aceita `@types/node ^20.19.0 || >=22.12.0` e `tsx ^4.8.1`; plugin React exige Vite `^8.0.0`; Vitest 5.1.2 aceita Vite `^6.4.0 || ^7.0.0 || ^8.0.0` e tipos Node `^22.0.0 || >=24.0.0`. Vite/plugin exigem Node `^20.19.0 || >=22.12.0`, Vitest aceita Node 24, tsx 4.23.16 exige Node >=18 e Wrangler >=22.19. Nenhum desses pacotes declara peer que rejeite TypeScript 7. A estação padrão permanece em Node 22.23.2, mas esta validação usou Node **24.12.0** isolado e Java 21. Os tipos Node 26 excedem o runtime: nenhuma API exclusiva do Node 26 foi introduzida; testes de servidor e ferramentas executaram no Node 24.

**Limite dos globais:** `strict`, `types`, bibliotecas DOM e o `skipLibCheck: true` já existente foram preservados. A checagem normal de todos os fontes passa. Um diagnóstico adicional com arquivo vazio, DOM/Worker/Node e `skipLibCheck` desativado reproduziu colisões na combinação anterior da main (TypeScript 5.9.3, tipos Node 22.20.8 e Worker 5.20261216.1: 110 diagnósticos) e na nova (356); TypeScript 7 com tipos anteriores produziu 341. Os totais não são comparação direta de gravidade: o compilador mudou a apresentação dos identificadores duplicados. Não se declara ausência de conflitos entre todas as bibliotecas globais sem `skipLibCheck`; a mistura já existe na base e continua como limite da configuração atual. O diagnóstico completo do projeto também foi guardado. Nenhuma opção foi afrouxada para aprovar a atualização.

Resultados locais: **302 unitários/de servidor em 42 arquivos**, **15 regras/transporte REST** em emulador Firestore isolado `demo-gestao` na porta 18091, **154 E2E desktop/celular**, **38 acessibilidade** e **15 PWA aprovados, com as três exclusões preexistentes conforme perfil**. Build TypeScript/Vite, `npm run check:worker` e `wrangler deploy --dry-run` aprovados; ambos os dry-runs empacotaram 3136,19 KiB (628,59 KiB gzip), sem publicação. Unitários com quatro workers e suítes de navegador com dois, sem mudar timeouts, cobertura ou exclusões. Não houve falha das suítes nem necessidade de correção de código-fonte. O build conserva o aviso de chunks maiores que 500 kB.

Evidências locais ignoradas em `artifacts/deps-20261228/`: `compatibility.log`, `dependency-tree.json`, `audit-production.json`, `build.log`, `unit.log`, `rules.log`, `e2e.log`, `a11y.log`, `pwa.log`, `worker.log`, `wrangler-dry-run.log` e diagnósticos `globals-*.log`. Configuração temporária do emulador removida ao encerrar a execução.

**Destino dos PRs:** substituição de #35 (TypeScript/Node), #38 (Vite/React), #39 (Worker types), #40 (ícones) e #41 (Wrangler) pelo [PR único #54](https://github.com/contatoaaaclp-design/gestao/pull/54). O encerramento dos originais fica condicionado à CI verde no commit consolidado, com comentário de referência ao substituto e à execução aprovada. Todos os sete pacotes entraram; nenhuma incompatibilidade exigiu exclusão de pacote ou `ignore` no Dependabot. Sem merge, deploy manual, credencial nova, alteração de permissões ou escrita de dados de produção; a versão publicada permanece `964fcdd`.

## API 1.4 publicada e conector real — 28/12/2026

Os PRs [#51](https://github.com/contatoaaaclp-design/gestao/pull/51) e [#52](https://github.com/contatoaaaclp-design/gestao/pull/52) foram incorporados. O [pipeline 52411723750](https://github.com/contatoaaaclp-design/gestao/actions/runs/52411723750) aprovou **302 testes unitários/de servidor, 15 regras, 154 E2E, 38 acessibilidade e 15 PWA**, com três exclusões PWA preexistentes. Build, Worker, comparação do artefato e publicação aprovados em Node 24. Commit publicado `964fcdd517e3fc9055141c49df06bfb32d268f4b9383e6590f9e11ec613a7f7f`, às **20h59min06s de São Paulo**; Worker `fa71cd55-b90f-461f-8baf-7fd2cdf14c80`.

Conferência pública após o deploy: frontend e API retornam exatamente esse commit; OpenAPI 1.4.0 contém lote e documento textual; app, demo, manifesto e service worker retornam 200. Quatro rotas privadas retornam 401 com código estruturado e requestId correspondente ao cabeçalho. Demonstração publicada inspecionada em desktop e celular: cartões e comandos disponíveis, zero erros de página e zero requisições Firestore nos dois perfis. Esse ensaio de interface usa demonstração, sem sessão institucional ou gravações reais.

Com credencial temporária criada pelo usuário na interface normal, limitada somente ao quadro Atas e com leitura/escrita/exclusão, passaram **29 requisições autenticadas**: permissões, negação de outro quadro, preservação das exigências de sessão humana, criação/leitura de dois itens descartáveis, contexto, busca paginada, documento literal e conflito de versão, prévia de lote sem escrita, continuação até concluir, replay sem nova alteração e conflito de lote desatualizado. Documento e segundo item removidos ao final pelo próprio conector. Nenhuma chave foi incorporada ao código ou relatório. A primeira execução parou antes de gravar por uma premissa incorreta do roteiro: o quadro Atas existente usa `accessPolicy=shared`; o roteiro foi corrigido sem alterar a configuração do quadro.

**Agenda real da Mesa:** o usuário enviou o primeiro item pela sessão normal e confirmou sincronização às **21h04min20s**, sem erro. A consulta autenticada confirmou destino Mesa e o mesmo instante de sincronização. Uma alteração pelo conector definiu **02/01/2027, 10h–11h30, America/Sao_Paulo**, com nova sincronização às **21h05min25s** e sem erro. Exclusão do item pelo conector retornou `deleted=true`, vínculo Google em `syncState=removed`, sem erro; nova leitura retornou 404. Esse resultado confirma a atualização e remoção aceitas pela integração real; não inclui inspeção visual independente do evento no Google. Nenhum arquivo Drive estava associado ao item. Evidências: `google-inspect-real.json`, `google-timed-real.json` e `google-cleanup-real.json`, no diretório de artifacts ignorado.

As leituras de verificação após alterações usam parâmetro único de consulta para não reutilizar o cache privado de até 30 segundos. Isso não demonstra consistência imediata de clientes que reutilizam a mesma URL. Evidências locais ignoradas: `artifacts/productivity/deployment-smoke.json`, `production-ui-smoke.json`, `live-connector-report.json` e imagens `published-cards-*.png`.

**Drive real da Mesa:** o usuário exportou a ata descartável em PDF institucional para Gestão 2027, abriu o arquivo e confirmou cabeçalho, título, parágrafos e acentos íntegros. A API confirmou o vínculo de um PDF com o nome esperado. O usuário informou ter movido somente esse arquivo para a lixeira e que a busca não o encontra mais. A remoção do arquivo foi confirmada pelo usuário; o conector não dispõe de consulta ao estado atual do Drive nem realizou exclusão direta no Google. O item descartável, sem vínculo de Agenda, foi então removido pelo conector, com `deleted=true` e leitura posterior 404. Evidência local ignorada: `artifacts/productivity/drive-live-report.json`. Todos os três itens e o documento criados nos ensaios foram removidos pelo fluxo normal; histórico/auditoria e lixeira não foram expurgados.

**Aplicativo Muse:** após o roteiro de atualização do OpenAPI e consultas de permissões, busca paginada por “reunião” no quadro Atas e contexto de um resultado quando disponível, o usuário confirmou que o teste passou. Essa confirmação é a evidência do ensaio dentro do aplicativo; a execução não foi observada diretamente pelo agente. As escritas, conflitos e lotes foram validados por HTTP autenticado conforme descrito acima, sem afirmar que esses fluxos de escrita também foram executados pelo Muse.

**Validações complementares:** demais contas Google, transferência/fallback/reconexão, formato TXT, escritas dentro do aplicativo Muse e Push em aparelhos físicos. Os estados de conexão registrados no banco não comprovam uma chamada atual ao Google. **Encerramento:** o usuário optou por pular a revogação da credencial temporária “Homologação PR51”; ela foi mantida ativa, com escopo e validade originais. A credencial habitual do Muse também foi preservada.

## Contraste durante animações — preparação da publicação de 28/12/2026

O PR #51 foi mesclado em `6876fb2`. O [pipeline da main 52409472841](https://github.com/contatoaaaclp-design/gestao/actions/runs/52409472841) aprovou servidor, build, Worker e regras, mas bloqueou a publicação por contraste insuficiente no toast enquanto sua animação alterava a opacidade. Um teste novo congela a animação em 30% do tempo e executa axe: falhou nos dois perfis antes da correção, com contraste 1,83:1. O comportamento anterior também fazia o toast perder temporariamente a centralização horizontal.

A correção mantém opacidade total durante a entrada de modais/avisos e preserva `translateX(-50%)` no toast. Movimento curto e preferência de movimento reduzido permanecem. **38 testes focados** (feedback e fase 1, desktop/celular) e build aprovados localmente após a correção; a CI repete toda a suíte, agora com **154 E2E**. Nenhum timeout, exclusão ou auditoria foi flexibilizado. A primeira tentativa da main publicou zero alterações.

Antes da mesclagem foi criada cópia JSON privada de 12 quadros e 310 registros, fora do repositório, com acesso local restrito. Não inclui binários nem contas Firebase Auth e representa leitura paginada, sem transação global. O navegador conectado permaneceu indisponível. A homologação autenticada do conector usará uma credencial gerada pela interface do Farol; a conta de serviço não foi usada para simular uma sessão humana ou criar tokens do conector fora do fluxo normal.

## API 1.4 e produtividade — validação local em 28/12/2026

Implementação na branch `feat/api-productivity-20261228`, baseada em `510eb70`. Escopo, contratos, limites e roteiro real em [API e produtividade](MELHORIAS-API-PRODUTIVIDADE-2026-12-28.md). Inclui prévia/continuação idempotente de lotes com uma gravação por chamada, erros estruturados, busca/contexto e documentos textuais Muse, saúde institucional e pendências Google, horários explícitos, PDF/TXT de atas, visualizações pessoais/compartilhadas, comandos, cartões, painel lateral e até cinco aparelhos Push com preferências/diagnóstico.

Verificação final local: **302 unitários/de servidor em 42 arquivos**, **15 regras/transporte REST** no emulador Firestore `demo-gestao` (porta 18089), **152 E2E** desktop/celular, **38 acessibilidade** e **15 PWA** aprovados, com **3 exclusões PWA preexistentes por perfil**. TypeScript/Vite e `wrangler deploy --dry-run` aprovados. API completa inicializada no `workerd`, incluindo dependência PDF, OpenAPI 1.4.0 e 401 com requestId/código estruturado. A auditoria de dependências de produção retornou zero vulnerabilidades conhecidas. Execução local em Node 22.23.2/Java 21; a CI configurada em Node 24 ainda deve validar o commit antes de publicação. A regressão de compatibilidade adicional verifica que clientes Push antigos não substituem os aparelhos novos nem ultrapassam cinco inscrições.

Correções encontradas durante a validação: rótulo acessível dos comandos/modo compacto; barra de lote que excedia a largura do celular e interceptava cliques; ordem anterior/próximo que mudava após salvar na demonstração; respostas incompletas de APIs antigas/simuladas não podem quebrar visualizações salvas; seção Google preserva a região acessível anterior. A primeira regressão completa teve dez falhas antes dessas correções; repetição completa aprovou os 152 casos sem aumentar timeout, remover testes ou alterar exclusões. Build e Worker foram repetidos após a revisão final dos contratos. O emulador inicialmente recusou configuração dentro de artifacts por regras fora da raiz; repetido com configuração temporária na raiz e projeto demo. A configuração temporária foi removida. Os estados de Agenda de um lote são persistidos como pendentes, sem aguardar o Google na requisição do lote.

Inspeção visual: cartões e detalhes em desktop/celular; PDF de teste com cinco páginas renderizadas e conferidas, com cabeçalho, acentos, parágrafos e paginação, sem linha de continuação isolada. Arquivos de evidência ignorados pelo Git em `artifacts/productivity-*` e `artifacts/productivity/`.

Não houve publicação, criação de dados reais, revogação de chave ou alteração OAuth nesta validação. Testes Google/Push usam transportes simulados. Acesso nativo ao navegador indisponível. Os PRs de dependências foram revisados e mantidos separados; não foram mesclados.

Após fornecimento do JSON pelo usuário fora do repositório, a credencial foi validada e o acesso de leitura real ao Firebase foi aprovado. Consulta limitada a membros e às seis conexões Google, com trava local contra métodos de gravação e relatório sem tokens, chaves, e-mails ou UIDs. As seis contas têm Agenda/Drive registrados sem reconexão requerida ou erro no registro de conexão. Há sincronização de Agenda registrada para Mesa/Esportes/Marketing/Produtos e de Drive para Mesa. Ausência de registro para os demais não comprova falha. A consulta não acessou Calendar/Drive ao vivo e não substitui homologação com os titulares. Evidência mínima ignorada: `artifacts/productivity/google-health-real.json`. Credencial e conteúdo original não foram copiados para o Git ou para a documentação.

## Página pública de privacidade — 23/12/2026

Testes novos verificam `/privacidade` sem login e com JavaScript desligado, resposta HTML 200, conteúdo/data/logo, ausência de scripts e de requisições Firebase/Firestore/API, links na tela de entrada e em Configurações. Teste do Worker confirma entrega pelo asset público sem consulta ao banco. Layout inspecionado em desktop e celular; auditoria axe incorporada aos dois perfis. O HTML não carrega fontes externas nem o aplicativo React. O mapeamento de URL local reproduz o comportamento de HTML sem extensão do Cloudflare Static Assets, sem modificar o Worker em produção.

O [pipeline 51315253501](https://github.com/contatoaaaclp-design/gestao/actions/runs/51315253501) repetiu toda a suíte em Node 24 com sucesso (**216 unitários, 15 regras, 82 e2e, 38 acessibilidade e 15 PWA**, com três PWA ignorados por não se aplicarem ao perfil), aprovou build/dry-run e publicou `cf46fc3` em 23/12/2026 às 08h02 de São Paulo. Worker `feffb4ca-627e-4d22-91e8-7ea6450d5bae`; [PR automático #28](https://github.com/contatoaaaclp-design/gestao/pull/28). Conferência pública: `https://farol.aaaclp.com/privacidade` retorna HTML 200 sem tags `<script>`, com título, data, escopos Google e logo `/letterhead/aaaclp.png` (200); `https://gestao.aaaclp.com/privacidade` redireciona 308 para o domínio oficial; `/version.json` e `/api/v1/version` confirmam o commit `cf46fc3`. Preencher nome Farol, página inicial, URL de privacidade e e-mail do desenvolvedor no console Google permanece tarefa manual; a publicação não conclui branding ou verificação OAuth automaticamente.

## Google Agenda e Drive — 23/12/2026

Cobertura acrescentada: escopos mínimos/offline, identidade da conta, uso único e expiração de estado OAuth, cifragem e ausência de token no status, refresh/reutilização, `invalid_grant` sem repetição, indisponibilidade temporária, revogação/desconexão, dia inteiro, idempotência e novo vínculo após exclusão, atualização/exclusão pelo scanner, isolamento da conta dona do quadro, ausência de consulta para itens sem vínculo, erro visível sem loop, confirmação de gestão, ID de arquivo reservado antes de upload e recuperação de resposta perdida. Regras negam acesso SDK a integrações, estados OAuth e reservas de operação, inclusive para administradores.

Os fluxos novos de navegador verificam os serviços em desktop/celular e executam conectar → evento → upload → desconectar → reconectar contra handlers reais com respostas Google inteiramente mockadas. A suíte de regressão também cobre login demonstrativo, Muse, quatro fases, acessibilidade e PWA. Houve uma falha inicial no texto acentuado do painel novo; corrigida e verificada novamente. Nenhuma chamada aos serviços reais Google ou alteração de permissões/arquivos/eventos reais foi feita pelos testes.

Resultado local: **215 unitários, 15 regras, 78 e2e, 36 acessibilidade e 15 PWA aprovados**, com três PWA ignorados por não se aplicarem ao perfil. Build e dry-run aprovados. A CI usa Node 24; a estação local executou com Node 22.23.2. O pipeline repete toda a suíte no runtime exigido antes de permitir a publicação.

O [pipeline 51244829263](https://github.com/contatoaaaclp-design/gestao/actions/runs/51244829263) repetiu toda a suíte com sucesso em Node 24 e publicou `4b4f0ed` em 23/12/2026 às 01h16 de São Paulo. Worker `52ebbf6b-a41c-45d0-8a13-26a79d780db0`; [PR automático #27](https://github.com/contatoaaaclp-design/gestao/pull/27). Frontend `/version.json` e API `/api/v1/version` conferidos no mesmo commit publicado; status/OpenAPI/manifesto/service worker 200, rotas privadas de integração e ações de Agenda/Drive 401 sem credencial. Evidência local em `artifacts/google-production-smoke.json`; não houve consulta autenticada ou escrita Google nesse smoke.

Pendências reais: executar todo o checklist de [GOOGLE.md](GOOGLE.md) após conferir a configuração institucional existente. Conferir escolha de conta, consentimento, evento de dia inteiro, atualização/exclusão, pasta privada, arquivo e ata `.txt`, cancelamento da confirmação, bloqueio entre diretorias, token revogado e reconexão. Publicação e testes simulados não substituem essa homologação. Os nomes dos segredos OAuth e INTEGRATION_KEY já foram confirmados no Worker; valores não foram consultados nem alterados.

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


## Formulários configuráveis — 22/12/2026

Implementado localmente: editor de campos extras e mapeamento de colunas, ordem, ajuda, obrigatoriedade, grupo, confirmação, abertura/encerramento, e-mail válido opcional, link revogável/regenerável, contagem e CSV de respostas. Cada envio guarda respostas e rótulos no item. Anexo de até 10 MB é enviado pelo servidor ao bucket privado; download continua exigindo acesso ao quadro. Honeypot, limite por IP (independente de regeneração do link), 50.000 caracteres e limite de 11 MB no corpo protegem a coleta sem serviços pagos. Um anexo por resposta.

Arquivos principais: `shared/forms.ts`, `shared/model.ts`, `worker/forms.ts`, `worker/index.ts`, `src/PublicFormSettings.tsx`, `src/BoardView.tsx`, `src/ItemDetail.tsx`, `tests/forms.test.ts`, `e2e/public-form.spec.ts`.

Verificação local do item 1: 90 testes unitários, 12 de regras Firestore em emulador isolado na porta 18089, 32 e2e existentes mais 2 do formulário (desktop/celular), 36 de acessibilidade e 12 PWA aprovados (3 cenários PWA ignorados conforme perfil); build aprovado. O e2e usa handlers reais com banco e transporte Supabase simulados; não comprova infraestrutura remota. A primeira execução axe perdeu o servidor compartilhado; repetição isolada aprovou 36/36. A porta 8080 não atendia ao emulador; usada instância na 18089.

Pendente com contas institucionais reais: mesa e Produtos configurarem e enviarem o formulário; comprovar upload/download privado no Supabase, bloqueio de Eventos e demais diretorias sem acesso, exportação, limites por IP e encerramento. Sem publicação ou validação em produção nesta execução.


## Item 2 — categorias, etiquetas e moeda — execução local em 22/12/2026

Resultado final das verificações executadas:

| Verificação | Resultado |
| --- | --- |
| `npm test` | 22 arquivos, 97 testes aprovados |
| `npm run test:rules` com `FIRESTORE_EMULATOR_HOST=127.0.0.1:18089` | 13 aprovados |
| `npm run test:e2e` | 36 aprovados em desktop/celular |
| E2E direcionado após ajustes finais: `categories.spec.ts` e `public-form.spec.ts` | 4 aprovados |
| `npm run test:a11y` | 36 aprovados |
| `npm run test:pwa` | 12 aprovados, 3 ignorados por perfil |
| `npm run build` | TypeScript e Vite aprovados |
| `npm run check:worker` | Empacotamento dry-run aprovado; nenhuma publicação |

Os novos e2e também executam axe na página pública e na tabela com categorias. Foi encontrado e corrigido contraste insuficiente de etiquetas/botões. As falhas iniciais de seletores dos novos testes foram corrigidas para os nomes acessíveis existentes. Os testes unitários cobrem tipos/limite de colunas, opções inválidas, moeda, contagem de exclusão e conflitos, renomeação/exclusão em itens e modelos com histórico, CSV, propostas Muse e restauração de backups antigos/novos. O teste de recorrência também verifica preservação dos novos valores. As regras existentes negam todas as escritas diretas; o novo cenário confirma leitura de resposta/anexo apenas por membro autorizado e bloqueia acesso direto às configurações/estatísticas públicas. O servidor revalida valores, opções e permissões.

Arquivos principais do item 2: `shared/columns.ts`, `shared/muse.ts`, `shared/model.ts`, `worker/columns.ts`, `worker/operations.ts`, `worker/db.ts`, `worker/discovery.ts`, `worker/marine.ts`, `worker/recurrence.ts`, `worker/openapi.ts`, `worker/index.ts`, `src/ColumnValue.tsx`, `src/ColumnOptions.tsx`, `src/BoardView.tsx`, `src/board/Table.tsx`, `src/board/Kanban.tsx`, `src/ItemDetail.tsx`, `src/App.tsx`, `src/style.css`, `tests/columns.test.ts`, `tests/recurrence.test.ts`, `e2e/categories.spec.ts` e `rules-tests/access.test.ts`; ajustes de integração em formulário e seus testes.

### Pendências de validação institucional real dos dois itens

1. Mesa/Produtos: montar formulário no editor conectado, abrir o link sem login, enviar dados e comprovante ao Supabase privado, conferir item/grupo/colunas e baixar o anexo por sessão autorizada; testar revogação, regeneração, CSV, e-mail, horário de encerramento e limite por IP. O e2e monta a configuração pelo handler e usa transporte Supabase/banco simulados; não substitui esse teste real do editor e da infraestrutura.
2. Eventos e demais diretorias sem acesso: confirmar que não leem resposta, item ou anexo de quadro restrito. Verificar também Financeiro com mesa versus diretorias.
3. Esportes: criar Modalidade, filtrar/agrupar em tabela e Kanban; renomear e excluir opção em uso, conferir confirmação com contagens, outros valores intactos e histórico.
4. Produtos: criar etiquetas/cor e moeda, conferir valores e somas pt-BR, importar/exportar CSV, aplicar modelo e executar recorrência com as novas colunas.
5. Mesa: restaurar backup antigo e novo em projeto institucional vazio, conferir categorias/valores/modelos e copiar os binários conforme o procedimento de backup; testar um volume representativo para as alterações atômicas de opções dentro dos limites gratuitos.
6. Muse: com token institucional limitado ao quadro, consultar opções, propor novos valores, confirmar/rejeitar pela revisão existente e provar bloqueio de outro quadro. Testar proposta antiga após exclusão de opção. Validar PWA/Safari em dispositivo real.

Contagem/CSV do formulário usam metadados dos novos envios; itens legados continuam no quadro sem inferência de origem. Nenhuma conta real foi usada, nenhum recurso pago foi adicionado e nada foi marcado como validado em produção.


## Ampliação da API Muse — 22/12/2026, ambiente local

| Verificação executada | Resultado |
| --- | --- |
| `npm test` | 23 arquivos, 110 testes aprovados |
| `npm run test:rules`, emulador isolado `127.0.0.1:18089` | 13 aprovados; inclui exclusão + auditoria em commit REST real |
| `npm run test:e2e` | 38 aprovados (desktop/celular) |
| `npm run test:a11y` | 36 aprovados |
| `npm run test:pwa` | 12 aprovados, 3 ignorados conforme perfil |
| `npm run build` | TypeScript e bundle aprovados |
| `npm run check:worker` | Empacotamento dry-run aprovado, sem publicação |

`tests/connector-access.test.ts` cobre credencial permanente e padrão legado de 30 dias, armazenamento sem chave em texto, revogação, suspensão, rebaixamento de papel, alcance dinâmico/fixo, novos quadros, permissões de diretoria/Financeiro, bloqueio de escrita em consulta/propostas, bloqueio de exclusão por método alternativo, criação/edição/exclusão direta, auditoria, exclusão financeira, propostas com token permanente, bloqueio de criação de outras credenciais/autoaprovação e compatibilidade do OpenAPI. O transporte do banco é simulado nesses testes. `e2e/muse-access.spec.ts` exercita as novas opções da tela, textos de autorização e axe; a demonstração não gera credenciais reais. A suíte de regras mantém o transporte REST do emulador para exclusão/auditoria.

Pendências com contas institucionais reais, após publicação:

1. Mesa: gerar credencial sem expiração, com todos os quadros acessíveis e execução direta/exclusão; cadastrar no Muse e atualizar o OpenAPI. Não reutilizar automaticamente as permissões da chave antiga.
2. Muse: consultar `/connector/permissions`, listar quadros seguindo paginação, criar quadro de teste e operar novo item. Editar e excluir o item, conferir lixeira/histórico; excluir quadro e conferir arquivo/restauração.
3. Diretoria: operar sua demanda e confirmar bloqueio de outras diretorias e Financeiro. Confirmar que só a mesa com alcance all pode criar quadros.
4. Criar outro quadro depois da emissão: comprovar acesso com all e ausência de acesso com selected. Revogar chave, suspender conta e remover acesso ao quadro: chamadas seguintes devem falhar nos respectivos casos.
5. Conferir anexos privados, formulários, modelos/recorrência e lançamentos financeiros de teste; confirmar que uma exclusão financeira não compõe mais listas/somas e conserva auditoria/backup. Testar download e exclusão de arquivo no Supabase real.
6. Credencial só de propostas: confirmar que continua sem executar diretamente e que aprovação/rejeição humana permanece funcionando. Troca de gestão deve revogar também credenciais sem expiração.

Sem validação no Muse real, sem deploy e sem alteração de dados de produção nesta execução. As credenciais existentes mantêm o comportamento anterior.


## Publicação integral — 22/12/2026, 13h30 (São Paulo)

Publicados frontend e Worker do commit `4b57bcea5f1a1cd17efb63134129c0d9237f688678d05be578bdf91a9cd4ed8d` em https://farol.aaaclp.com pelo [pipeline institucional 51109392256](https://github.com/contatoaaaclp-design/gestao/actions/runs/51109392256), concluído com sucesso. Inclui todas as alterações locais pendentes de navegação/paginação/rascunhos, formulários, categorias e autorização Muse, integradas às dependências já atualizadas em main. A comparação do artefato enviado/baixado passou; o deploy usou o dist testado, sem reconstrução.

CI com Node 24 e Java 21: 110 unitários, 13 regras, 38 e2e, 36 acessibilidade e 12 PWA aprovados (3 PWA ignorados por perfil). Build e empacotamento aprovados. Instalação, 110 unitários e build também conferidos localmente após integração das dependências.

Antes da publicação: backup local sanitizado em `artifacts/predeploy-backup-2026-12-22T16-23-09.975Z.json` (ignorado pelo Git), 12 quadros e 73 itens; bucket gestao confirmado privado. Regras publicadas e dez índices do Firestore confirmados READY, incluindo os três índices novos de histórico. Sem ativar plano pago.

Verificação pública após deploy: `/`, `/app`, status, OpenAPI 1.1.0, manifesto, service worker e assets retornaram 200; frontend `/version.json` e Worker `/api/v1/version` identificam o commit publicado. `/connector/permissions` sem credencial respondeu 401. O domínio antigo redireciona com 308 para o Farol. Na demonstração servida em produção, os seletores de alcance all, execução direta/full e validade sem expiração foram conferidos por navegador e captura visual, sem gerar credencial real. Evidências locais em `artifacts/release-verification-20261222.json` e `artifacts/published-muse-access-20261222.png`.

O registro da publicação foi versionado pelo PR #17. A publicação e o smoke público estão comprovados; continuam pendentes os testes funcionais com sessão real da mesa/diretorias, nova credencial no Muse, upload real pelo formulário e operações autenticadas. Credenciais antigas não foram alteradas nem ampliadas; gerar uma nova e reimportar o OpenAPI no Muse para usar as novas permissões.

## Correção da confirmação de propostas — 22/12/2026

`saveItem` agora compara `updatedAt` entre as leituras do quadro, conforme o padrão de `marine.ts`. A auditoria encontrou e corrigiu a mesma comparação frágil em `manageForm` e `publicForm`. As comparações de `memberIds`/`teamIds` em `saveBoard` envolvem arrays de strings, sem mapas cuja ordem de chaves possa variar; foram preservadas. As precondições Firestore `updateTime` dos commits permanecem intactas, assim como permissões, escopos e confirmação humana. Sem novos serviços ou custos.

Regressão pelo handler real: criação de proposta de atualização de item existente com token `read/propose`, seguida de `POST /proposals/:id/approve` com sessão humana simulada. Cobre leitura normal, quadro com chaves reordenadas (aprova e grava `Feito`) e mudança real de `updatedAt`/colunas (409, item intacto e proposta pendente). Banco e verificação JWT são simulados; não comprova aprovação autenticada em produção. Dois casos adicionais cobrem configuração/envio de formulário com chaves reordenadas e conflito real.

Verificação local com Node 24: 115 testes em 23 arquivos, TypeScript/build e `check:worker` aprovados. A [CI institucional 51148236278](https://github.com/contatoaaaclp-design/gestao/actions/runs/51148236278) aprovou também 13 testes de regras Firestore, 38 e2e, 36 de acessibilidade e 12 PWA (3 ignorados conforme perfil), além da comparação do artefato testado. Deploy concluído às 16h27 de São Paulo: commit `acb6f869a1219723d2c7d8abd0ec3f83643a240b67b1e573ff5eb1527598d565`, Worker `c4c54643-d647-4685-8b84-412adf7ea931`. Registro automático no [PR #18](https://github.com/contatoaaaclp-design/gestao/pull/18).

Smoke público às 16h28: `/`, `/app`, assets, status, OpenAPI 1.1.0, manifesto e service worker responderam 200; `/version.json` e `/api/v1/version` identificam o commit corrigido. A rota de permissões sem credencial mantém 401 e o domínio antigo mantém redirecionamento 308. Evidência em `artifacts/proposal-fix-smoke-20261222.json` (ignorado pelo Git). As sete propostas existentes não foram recriadas nem aprovadas nesta execução; a confirmação com sessão real permanece pendente. Não houve migração ou alteração das propostas existentes.

## Incidente de cota Firestore — 22/12/2026

Após relato de 503 em sessão/quadros/propostas/notificações/backups/navegação, uma leitura REST autenticada com a conta de serviço institucional retornou HTTP 429, `RESOURCE_EXHAUSTED`, `Quota exceeded.`. O backend converte falhas do banco em 503; o smoke público anterior não testava essa dependência autenticada. Evidência de monitoramento em `artifacts/firestore-quota-diagnosis-20261222.json` e `artifacts/firestore-billed-quota-20261222.json`, ignorados pelo Git. A consulta entre 08h UTC e aproximadamente 19h51 UTC mostrou 45.465 leituras agregadas (5.338 LOOKUP, 60 NOT_FOUND, 40.067 QUERY). Esses dados não identificam sozinhos a origem de todo o consumo nem confirmam qual limite específico disparou o bloqueio.

O tratamento agora explica a cota na API e nos listeners Firebase, preservando 503 para indisponibilidade do serviço e 409 para conflitos reais. A consulta periódica de propostas/notificações para quando recebe o erro de cota; não são feitas novas tentativas automáticas nesse intervalo. Adicionada a meta `mobile-web-app-capable`, mantendo compatibilidade Apple. O aviso de `beforeinstallprompt.preventDefault()` corresponde à instalação oferecida pelo botão, que já chama `prompt()` mediante clique; não explica a falha do banco. Nenhum cabeçalho de segurança foi relaxado para ocultar o aviso COOP do popup Google.

120 unitários, build/TypeScript e dry-run aprovados localmente com Node 24. Sem ativação de plano pago, alteração de permissões ou escrita em registros de produção. A atualização da mensagem não restaura cota. Se o bloqueio for diário, a documentação Firebase prevê renovação por volta de meia-noite do Pacífico (05h de São Paulo em dezembro); a recuperação autenticada deve ser confirmada após liberação: https://firebase.google.com/docs/firestore/quotas.

Publicado às 16h56 de São Paulo pelo [pipeline 51154539491](https://github.com/contatoaaaclp-design/gestao/actions/runs/51154539491): commit `f7bd17fed58957812ec1e4c1c39b58e4213e13876af4b0819fb7a95dff5d3eb3`, Worker `d7731a60-244a-4747-bf8d-5af239dda83f`, registro no [PR #19](https://github.com/contatoaaaclp-design/gestao/pull/19). CI: 120 unitários, 13 regras, 38 e2e, 36 acessibilidade, 12 PWA aprovados e 3 ignorados. Smoke às 16h57 confirmou versões frontend/API, meta mobile presente, proteção anônima 401 e nova mensagem de cota no 503. A sondagem usou token de conector deliberadamente inválido para provocar a consulta de credencial; não obteve acesso autorizado nem modificou dados. O Firestore continua bloqueado por cota; não declarar recuperação funcional. Evidência: `artifacts/quota-treatment-smoke-20261222.json`.

## Otimização de leituras — 22/12/2026

Implementada caixa de entrada por sinal privado por usuário, endpoint combinado com revalidação de permissões, agrupamento/serialização de consultas, suspensão de consultas de conteúdo em abas ocultas/sem rede, fallback de 15 minutos e backoff. Aprovação/leitura não reinicia todos os listeners do aplicativo. Backup ocioso passa de consulta a cada minuto para 30 minutos; trabalhos ativos continuam acompanhados a cada minuto. Detalhes, limites e cálculo em [QUOTAS.md](QUOTAS.md).

127 unitários em 26 arquivos, build/TypeScript e empacotamento Worker aprovados localmente com Node 24; 14 testes de regras aprovados em emulador isolado na porta 18089. Novos testes demonstram 50→19 leituras por atualização no cenário de 12 quadros/7 propostas/10 avisos em um quadro; quatro consultas de segurança em uma hora sem alterações, em vez de sessenta, sem perder sinais durante consulta/aba oculta/reconexão. Isso representa cerca de 97,5% menos leituras REST da caixa de entrada no cenário de teste, não uma garantia para o projeto inteiro. Sinais adicionam uma gravação pequena por destinatário apenas em alterações reais.

Teste de regras comprova acesso exclusivo ao próprio sinal, bloqueio de listagem/escrita, de outra conta, de pessoa suspensa e anônimo. Testes de aprovação mantêm o conflito 409 real, preservam proposta pendente na falha e verificam atualização do sinal após aprovação bem-sucedida. Sem mudança de escopos, planos ou infraestrutura paga. A recuperação do Firestore já bloqueado por cota permanece pendente de liberação do provedor.

Publicação concluída às 17h18 de São Paulo pelo [pipeline 51158172151](https://github.com/contatoaaaclp-design/gestao/actions/runs/51158172151), commit `530093b00676f619fa3dc36398952a049c34ffcaf07ed73292d4d83ed6443055`, Worker `b5124f18-ae77-4d49-9551-56589bd26218`. Todas as suítes passaram: 127 unitários, 14 regras, 38 e2e, 36 acessibilidade, 12 PWA e 3 ignorados por perfil; 38 e2e também passaram localmente. A preparação do Chromium levou mais tempo na CI, sem falha nas verificações. O registro automático está no [PR #20](https://github.com/contatoaaaclp-design/gestao/pull/20).

Regra dos sinais publicada no Firebase às 17h09, ruleset `6c470bdd-3e1c-424b-a911-9603d74297c6`, antes do frontend/Worker. Sem novos índices. O retorno de proposta a pendente também grava sinais atomicamente para outra aba que possa ter observado o estado de execução.

Smoke de produção às 17h19: versões frontend/API corretas, aplicação/status/OpenAPI/manifesto/service worker 200, bundle com `/inbox` e `inboxSignals`, nova rota protegida com 401 anônimo. A sondagem de dependência com credencial deliberadamente inválida continua recebendo 503 com mensagem de cota; não houve acesso autorizado ou gravação de dados de negócio. Evidência em `artifacts/inbox-optimization-smoke-20261222.json`. A otimização está publicada; a recuperação autenticada após liberação da cota ainda precisa ser confirmada. Salvar o trabalho e recarregar as abas antigas uma vez para encerrar a consulta periódica da versão anterior.

## Melhorias — Fase 1, 22/12/2026

Implementação e limites em PLANO-FASES-2026-12-22.md; estimativa de consumo em QUOTAS.md. Testes locais com Node 24.24.0, Java 21 e Chromium; nenhum dado real foi criado ou alterado.

- 140 unitários em 27 arquivos: testes novos cobrem painel isolado por conta, invisibilidade do Financeiro, localização/CSV/proposta Muse, cadeia em diamante/ciclo, prévia sem escrita, conflito e commit atômico, receitas de duas/três etapas/deduplicação/histórico/recusa de efeitos parciais, recusa de configuração pelo conector, visão externa com escape de HTML/colunas/expiração/revogação/criador suspenso, cálculo de saldo com horários desconhecidos, cache isolado/sanitizado/limpo e restauração das novas coleções sem link secreto. Transporte DB simulado nesses testes.
- 14 regras Firestore no emulador 127.0.0.1:18089; novos caminhos de preferências, links, visões, extratos e catálogos continuam server-only, inclusive para administradores no SDK cliente. As regras em produção não precisam ser alteradas para habilitar essas rotas de servidor.
- E2E desktop/celular: 12 cenários novos (seis por perfil) para painel persistente, localização, prévia/cancelamento/confirmação, receita, offline/logout e visão pública com handler real/banco simulado. Na suíte completa, 49/50 passaram; um aviso PWA duplicado cobriu Sair no celular. Corrigido e repetidos os dois cenários offline: 2/2 passaram. A publicação depende da nova execução integral na CI.
- Axe: suíte existente 36/36; os testes novos também auditam painel, receitas e visão externa. Corrigido contraste insuficiente de Ativa. Os novos testes não substituem validação assistiva com pessoas.
- PWA: 15/15 aprovados, 3 ignorados conforme perfil. Inclui recarga offline com snapshot de teste prévio, selo de horário, prazo ausente e limpeza local; nenhum HTML de conta/API/formulário é incluído no Cache Storage. A cópia privada de leitura fica separada em armazenamento local, por conta, com limite de cinco quadros. Um dispositivo sem rede só conhece as permissões da última sincronização.
- TypeScript/build e dry-run do Worker aprovados; o pipeline institucional repetirá as verificações antes de publicar seu artefato testado.

Pendências reais: mesa e diretoria montarem widgets sem vazamento; mesa confirmar extrato e horário dos Pix; receita executar pelo cron real uma única vez; duas contas disputarem reprogramação; mesa preencher/conferir os 25 locais; gerar/revogar link institucional e comprovar ausência de anexos/outros quadros; desligar rede num aparelho com sessão real e depois sair; conferir aprovação de localização pelo Muse e instalação/leitura no Safari físico. Nenhuma dessas verificações foi marcada como realizada. Não foi feita nova varredura de produção, cuja última evidência indicava bloqueio por cota. Nenhum recurso pago foi adicionado.

## Fase 1 publicada — 22/12/2026, 18h07 (São Paulo)

Commit `89d9084b44bc835ad802979beb25eefd233edce01b7f906ddd708deb4bbe318e` publicado pelo [pipeline 51169398522](https://github.com/contatoaaaclp-design/gestao/actions/runs/51169398522), Worker `2813f5a8-3bd8-440d-b254-85bb78deaccb`. A CI aprovou 140 unitários, 14 regras, todos os 50 e2e, 36 acessibilidade e 15 PWA (3 ignorados por perfil), build e empacotamento. O painel está na Visão geral da sessão Marine e da demonstração. A execução anterior foi cancelada antes do deploy para incluir essa integração. Registro automático no PR #21.

Smoke público às 18h09 confirmou frontend/API no mesmo commit, status/OpenAPI/manifesto/service worker/leitor offline 200, exclusão dos links externos do cache e 401 nas novas rotas sem autenticação. Evidência local: artifacts/phase-one-smoke-20261222.json. Não houve teste autenticado ou nova leitura de dados de negócio em produção; cota e contas reais continuam pendentes.

## Verificação local da Fase 2 — 22/12/2026

146 unitários em 28 arquivos aprovados; os seis casos novos cobrem extração sem inferências, lote idempotente e atômico, rejeição de destino/fonte/revisão/conector, diff por histórico e estados atuais, data/fuso/feriados e conflito do fechamento, período paginado e negação de Financeiro para diretoria. Banco simulado nos unitários.

14 testes de regras aprovados no emulador 18090: deny dos caminhos novos, além de transporte REST real com filtros de data e duas páginas de 30+16 documentos, sem lacunas/repetição. O emulador anterior na porta 18089 estava ocupado; a nova instância foi isolada e encerrada após o teste. Nenhuma regra ou índice novo precisa ser publicado.

Quatro e2e novos (dois em cada perfil): ata de teste mantém prazo/responsável vazios, não cria nada na extração, exige conferência da Agenda e só cria em Esportes após confirmação; resumo sintético conta conclusão explícita, marca diretoria sem movimento e baixa Markdown. Os quatro incluem axe sem violação grave/crítica. A confirmação UI usa demonstração; os testes de servidor verificam a transação real de domínio com transporte DB simulado. Build e dry-run aprovados. A suíte integral e publicação serão registradas após a CI.

Pendências institucionais: sessão real da mesa revisar texto de ata e encaminhar a cada diretoria; comparar resumo contra histórico de uma semana controlada; provar bloqueio com outras contas; testar disputa de fechamento e execução de receita a partir dos novos itens; fechar o primeiro período oficial em 08/01/2027 após 17h30. Dados atuais são lidos em páginas, sem snapshot global transacional. História legada incompleta não é reconstruída. Sem migração, backfill, envio externo ou recurso pago.

## Fase 2 publicada — 22/12/2026, 18h34 (São Paulo)

Commit `2ed9422897569024a190b2b53e7df8f6e3315f194a50ea33a223c0d53c4dd253`, [pipeline 51172502522, segunda tentativa](https://github.com/contatoaaaclp-design/gestao/actions/runs/51172502522), Worker `12229608-8638-4842-8d5b-ef53fc59453a`. A primeira tentativa aprovou os testes mas não localizou o artefato recém-enviado; ele foi confirmado pela API do GitHub. A segunda repetiu os checks, baixou/comparou o artefato e publicou sem fallback manual. CI: 146 unitários, 14 regras, 54 e2e, 36 acessibilidade, 15 PWA aprovados e 3 ignorados, build/dry-run aprovados.

Smoke público às 18h39: frontend e API identificam o commit correto; status/OpenAPI/PWA 200 e novas rotas de fechamento/histórico/ata sem credencial 401. Evidência local em artifacts/phase-two-smoke-20261222.json. Nenhum dado de negócio foi consultado ou alterado para esse smoke; testes autenticados e o primeiro fechamento real continuam pendentes.

## Verificação local da Fase 3 — 22/12/2026

157 unitários em 29 arquivos aprovados. Novos casos: geração/decodificação local de QR, pessoa de uma resposta de formulário, validação mínima/check-in, recusa de outro evento e revogação, ficha restrita da equipe e índice sem documentos privados; pagamento humano, repetição sem nova baixa, disputa concorrente/estoque insuficiente, preço desconhecido, margem, pedido idempotente, CSV brasileiro sem arredondar erro ou inventar data, prévia sem escrita, importação repetida sem duplicação, identificação estável da conta, previsto/realizado, cache financeiro sem comprovante e restauração de estoque/pedidos/índices. Transportes DB simulados nesses testes; não equivalem a transações autenticadas reais em produção.

14 regras em emulador isolado 18091 aprovadas: além das negações dos caminhos novos, batchGet REST devolveu os dois documentos existentes e omitiu o inexistente. Seis e2e (três por perfil desktop/celular) aprovados: previsão com realizado pendente e mapeamento CSV; venda com estoque intacto até confirmação e margem dos valores configurados; pessoa de evento e QR PNG gerado pelo bundle do navegador, realmente decodificado sem nome no conteúdo. Axe nesses seis cenários sem violações graves/críticas. A confirmação de estoque desses e2e é a demonstração; servidor é coberto pelos unitários. Não foi acionada uma câmera física nem importado um extrato bancário institucional. Build e dry-run aprovados; suíte integral/publicação dependem do pipeline.

Pendências reais: campos/documentos/autorização exigidos pela Secretaria para cada ônibus; alojamentos/turnos/lista de credenciamento e câmera Android/Safari; revisão de uma inscrição pública com anexo privado; Produtos configurar preço, custo, tecido, prazo e Pix reais e conferir pagamento/baixa/retirada em duas sessões; mesa mapear CSV Cora real, verificar duplicados, conciliar meios/horários e comparar orçamento/saldo contra extrato; confirmar proteção de exportação por perfil, cache ao alternar contas e recuperação após cota. Índices operacionais não são copiados como demandas na passagem de gestão; suas fichas permanecem no arquivo/backup. Sem ativação de serviço/plano/API paga.

## Fase 3 publicada e verificada externamente

Pipeline Verificações [51222818668](https://github.com/contatoaaaclp-design/gestao/actions/runs/51222818668), commit `709fe889ae4875a99a12d1bf2178f7f1b60fd596abfd4ac97aa9bb4bb1d08638`, Worker `37347d01-731a-4a59-8e1b-f98eb5786db5`, 22/12/2026 22h57 SP. CI aprovou 157 unitários, 14 regras, 60 e2e, 36 axe, 15 PWA e 3 ignorados; build/dry-run e artefato comparado. Smoke público 23h08 confirmou frontend/API na mesma versão e 401 das rotas novas sem autenticação. Nenhuma operação ou leitura autenticada de negócio. O run 51223031993 pertence ao Dependabot e não é a evidência do deploy.

## Fase 4 — verificação local

165 unitários em 30 arquivos aprovados: escopo de ficha/QR/conector, disputa de dois empréstimos, devolução com data válida e responsável/histórico; configuração anual obrigatória, sequência após cancelar, recusa de regressão/reuso, disputa atômica de emissão e conteúdo enviado preservado; protocolo e destinatário explícitos, lembrete deduplicado no scanner existente, sem disparar automações em índices; encerramento sem falso progresso, busca autorizada mesmo arquivada e invisibilidade sem acesso; backup/restauração em destino vazio; PDF local longo com várias páginas. DB simulado nesses testes, sem contas reais.

14 regras Firestore no emulador 18091 aprovadas, incluindo negação SDK dos caminhos materials/offices/retrospective/officeCounters mesmo para admin. Seis e2e novos em demonstração (três desktop/três celular), com axe sem violações graves/críticas: patrimônio e QR/ficha, empréstimo/devolução com pessoa/data, dois ofícios sequenciais apesar do cancelamento e PDF efetivamente baixado, retrospectiva/encerramento e bloqueio de alterações. Seletor institucional recebeu aria-label após quatro falhas iniciais; repetição aprovada 6/6. Tipagem dos testes corrigida após erro de compilação; build/TypeScript e dry-run finais aprovados.

PDF do próprio navegador extraído com PyMuPDF: duas páginas, número 005/2027, marca RASCUNHO e assunto presentes. As duas imagens renderizadas foram inspecionadas individualmente; sem corte, sobreposição ou texto faltante. Somente os logos/timbre do modelo legado foram reutilizados, sem corpo ou assinaturas antigas. Ferramentas Poppler não estavam disponíveis; renderização feita com PyMuPDF. Artefatos locais de teste não são ofícios institucionais emitidos.

Pendências com contas/aparelhos reais: acesso/revogação de ficha/arquivo e QR físico, conferência de numeração legada por ano, PDF/assinatura/cargo institucionais e lembrete recebido pela conta escolhida; revisão/encerramento real do evento, busca após passagem de gestão e restauração completa de arquivos privados; demais pendências reais das fases 1–3 permanecem. Publicação e suíte integral da fase 4 serão acrescidas após o pipeline. Nenhum serviço pago ou envio externo.

Proteção adicional: restauração de backup exige nova conferência dos contadores anuais antes de emitir outro ofício. Backup paginado não é snapshot global e pode anteceder emissão posterior; a conferência evita reutilização após recuperar uma cópia antiga. Teste de restauração cobre bloqueio e liberação somente após novo número conferido. Patrimônio também limita a ficha serializada a 750 KB antes de gravar, além do teto de movimentos.

## Fase 4 publicada — resultado final de CI e smoke

22/12/2026 23h18 SP, commit `ee7db880c687ba6eda3812f9f93ce6bfb530167ff9e328ac3db25d888589c7a6`, Worker `02bf604c-78ad-4dea-948b-d1afc8c2e5b6`, [pipeline 51225928415](https://github.com/contatoaaaclp-design/gestao/actions/runs/51225928415), PR automático de registro #24. Pipeline anterior 51225623593 cancelado durante e2e, sem deploy, para incluir a proteção de restauração.

CI integral aprovada: 165 unitários (30 arquivos), 14 regras Firestore em emulador, 66 e2e desktop/celular, 36 axe e 15 PWA (3 ignorados conforme perfil). Build/TypeScript, dry-run, artefato enviado/baixado e comparado, deploy do artefato testado aprovados. PDF longo já conferido visualmente nos dois perfis locais; a CI também baixou o PDF no teste de ofícios.

Smoke público 23h19 SP: version.json e API version no mesmo commit esperado; status/OpenAPI/manifesto/service worker/leitor offline 200; exclusão de convidados do cache preservada; logos image/png 200; contador e três rotas institucionais 401 sem credencial. artifacts/phase-four-smoke-20261222.json e artifacts/phase-four-ci.log são evidências locais ignoradas pelo git. Nenhuma leitura de dados internos, sessão real ou escrita institucional no smoke.

Quatro fases implementadas/publicadas, mantendo as pendências de homologação institucional já enumeradas. Não declarar como executados: login com contas reais, emissão/protocolo/lembrete real, câmera física, CSV Cora institucional, Pix real, automação real entre diretorias, proposta Muse autenticada, inventário/QR físico, fechamento oficial da semana ou do evento e recuperação completa do bucket. Essas etapas exigem os dados e a operação institucional conferidos; nenhum valor, prazo ou responsável foi preenchido por presunção.
## Roteiro real: bastidor do conector Muse — 22/12/2026

**Situação desta entrega:** validação com contas e aparelhos reais pendente. Testes locais e publicação são registrados separadamente em STATUS.md. Execute após a cota do Firestore liberar, com a mesa (contato.aaaclp@gmail.com) e uma diretoria em perfis separados do navegador. Use apenas dados institucionais conferidos; não cole credenciais em documentos, URLs ou capturas. Registre o consumo antes/depois no console Firebase já existente, sem painel novo no Farol. Se houver erro de cota, pare e retome quando liberar.

1. **Limpeza importada — mesa.** Abra Caixa de entrada. Confira se ainda existem as sete propostas pendentes previstas; se a quantidade mudou, registre a quantidade encontrada e investigue antes de agir. Em cada proposta, confira item, quadro, status atual e status proposto. Confirme somente as alterações corretas e abra os quadros para conferir os status resultantes. Registre os sete resultados individuais; não considere uma proposta aprovada só porque o botão foi clicado.
2. **Grupo — mesa.** Peça ao Muse uma proposta de renomeação do grupo “No calendário e no Monday” no quadro correto, informando o novo nome escolhido pela mesa. A proposta usa action rename_group e payload group/newName, sem itemId. Confira “Renomear grupo”, nome anterior e novo na Caixa de entrada. Antes de confirmar, verifique que o grupo mantém o nome antigo. Confirme e confira novo nome, itens preservados, modelos/formulário que usavam o grupo e registro no histórico. Para o caminho direto, use uma credencial com write e peça renomeação deliberada do grupo escolhido; confira execução sem proposta e histórico. Grupo inexistente/nome em branco devem ser recusados. Nenhum nome novo é presumido neste roteiro.
3. **Formulário e anexo — mesa/diretoria.** Configure um formulário público em quadro autorizado, com campo de anexo. Abra o link numa janela sem login e envie uma resposta real com arquivo institucional permitido. Confira item e respostas no quadro e baixe o arquivo com a conta autorizada. Copie a URL de acesso do arquivo no Farol para o perfil de uma diretoria sem acesso: deve recusar. O link assinado temporário de armazenamento pode funcionar durante seus 60 segundos de validade; após expirar, deve parar. Não confunda esse link temporário com a rota autenticada do Farol. Não publique o anexo para realizar o teste.
4. **PWA/Push — aparelho físico.** Instale o Farol pelo navegador do celular, abra-o autenticado como revisor autorizado e ative notificações. Gere uma proposta permitida pelo Muse. Com o aplicativo em segundo plano, confira recebimento do Push, abertura da proposta correta e possibilidade de revisão. Registre modelo/aparelho, navegador, permissão e resultado. Emulação de celular no computador não comprova esse passo.
5. **Credencial de diretoria.** Na conta da própria diretoria, abra Configurações → Conector Muse. Selecione “Somente os quadros selecionados”, os seis compartilhados e o quadro da diretoria; não selecione Financeiro ou outra diretoria. Escolha **Escrita direta sem exclusão**, validade **1 ano**, e gere a credencial. Guarde o segredo apenas no armazenamento seguro do Muse. Peça listagem: devem aparecer exatamente sete quadros autorizados. Faça uma criação/edição institucional autorizada, confira efeito imediato e histórico. Tente excluir esse registro pelo Muse: deve recusar, preservando os dados. Confira também recusa de arquivamento e de exclusão de comentário, documento, modelo, automação, formulário e arquivo, usando registros previamente escolhidos para conferência. Revogue uma credencial de teste ao terminar e confira recusa; suspensão/troca de gestão devem ser testadas somente com contas de teste e procedimento institucional aprovado.
6. **Visão agregada — mesa e diretoria.** A mesa abre Configurações → Conector Muse e clica **Preparar próxima página dos resumos**. Repete até todos os quadros ficarem prontos, observando a cota; se houver alterações simultâneas, a preparação pode reiniciar. No Muse, atualize a documentação OpenAPI (versão 1.2.0) e peça `GET /connector/overview` com cada credencial. Mesa: todos os quadros de seu alcance, incluindo Financeiro quando autorizado. Diretoria: somente seus sete. Compare total/status, vencidos, vencendo hoje até +7 dias, sem prazo, parados há mais de sete dias, propostas não expiradas e última atualização com os quadros. Itens arquivados/excluídos não entram; concluídos não entram nos vencidos/a vencer/parados. Faça uma alteração autorizada e consulte novamente para conferir atualização. ready:false significa preparação pendente; não é contagem zero. Nenhuma resposta pode conter notas, comentários ou anexos. Trocar o alcance não concede permissões que a conta não possui.
7. **Registro.** Preencha uma linha por resultado, sem segredos ou conteúdo privado de anexos. Falha ou etapa não executada continua pendente; não registrar aprovação presumida.

| Etapa | Data/hora (São Paulo) | Perfil (mesa/diretoria) | Passou / falhou / pendente | Evidência sem segredo | Leituras antes/depois e observações |
|---|---|---|---|---|---|
| 1. Sete propostas e status | — | — | Pendente | — | — |
| 2. Grupo por proposta/direto e histórico | — | — | Pendente | — | — |
| 3. Formulário/anexo e acesso negado | — | — | Pendente | — | — |
| 4. Instalação/Push físico | — | — | Pendente | — | — |
| 5. Sete quadros/escrita/recusa de exclusão | — | — | Pendente | — | — |
| 6. Resumos/contagens/isolamento | — | — | Pendente | — | — |

### Evidência automatizada desta entrega

Publicado em 22/12/2026, 23h41 (São Paulo), commit `9a7fca9`, pelo [pipeline 51229730489](https://github.com/contatoaaaclp-design/gestao/actions/runs/51229730489). CI: 176 unitários, 14 regras no emulador, 70 e2e desktop/celular, 36 acessibilidade e 15 PWA aprovados; três PWA ignorados conforme perfil. Build/dry-run e artefato de publicação aprovados. Às 23h42, verificação pública confirmou a versão do frontend/API, OpenAPI 1.2.0 com as operações novas e recusa 401 sem credencial nas três rotas novas. Não houve acesso autenticado a dados institucionais nem preparação de resumos em produção. Essa evidência não preenche nenhuma das linhas de homologação real acima; consumo real de cota, contas e aparelhos continuam pendentes.
## E-mail transacional Resend — 23/12/2026

Automação local aprovada: 198 unitários, 14 regras Firestore em emulador de portas isoladas, 74 e2e desktop/celular (o PDF móvel excedeu o tempo durante suítes simultâneas e passou na repetição isolada), 36 verificações de acessibilidade e 15 PWA, com três PWA ignorados conforme perfil. Build e dry-run aprovados. A fila foi exercitada também no runtime local Cloudflare com SQLite e transporte Resend mockado. Testes não enviaram e-mails reais. O [pipeline 51235828327](https://github.com/contatoaaaclp-design/gestao/actions/runs/51235828327) repetiu a suíte integral com os mesmos totais aprovados; os 74 e2e passaram na execução completa. Publicação concluída em 23/12/2026 às 00h20 de São Paulo, commit `af08702`. Às 00h21, frontend consultado com cache renovado e API retornaram esse commit, e GET de configuração e POST de teste/retomada/reconciliação recusaram acesso sem autenticação (401). Nenhuma conta institucional foi acessada para homologar e-mail real. A primeira consulta ao version.json sem renovar cache ainda retornou a versão anterior; o artefato atualizado foi confirmado em consulta nova.

Cobertura nova: agrupamento/janela móvel, deduplicação e redeploy, payload/chave estáveis no retry, backoff, limites diário/mensal, cotas do provedor, entrega incerta após 23 horas, retenção e retomada administrativa, concorrência/revogação de permissões, proposta já confirmada, isolamento financeiro/diretorias, opt-out, ausência de configuração/cadastro, escape de HTML e ausência de consultas Firestore para montar o envio. E2e cobre preferências nos dois perfis e o ciclo da fila com Resend mockado.

| Homologação real | Estado | Evidência necessária |
|---|---|---|
| Conta Resend Free e domínio `aaaclp.com` Verified | Validado pela mesa (23/12/2026) | Conta `contato.aaaclp@gmail.com`, domínio verificado e `RESEND_API_KEY` cadastrado no Worker |
| Teste administrativo recebido pela mesa | Validado pela mesa (23/12/2026) | Tela exibe “E-mail configurado.” e teste anterior recebido de `farol@aaaclp.com` |
| Conferência visual do novo modelo (desktop, celular e sem imagens) | Pendente | Novo teste recebido após publicação do layout com brasão da Atlética |
| SPF/DKIM/DMARC autenticados | Pendente | Resultado dos cabeçalhos de um e-mail recebido |
| Proposta real recebida só pela conta dona | Pendente | Proposta institucional autorizada e perfis conferidos |
| Preferências e acesso entre diretorias | Pendente | Opt-out respeitado; outra diretoria não recebe |
| Atribuição, prazo, ata e fechamento semanal | Pendente | Dados reais revisados e destinatários corretos |

### Reformulação do modelo de e-mail — 23/12/2026

Cobertura automatizada adicionada: template HTML/texto com brasão colorido da Atlética (`/brand/aaaclp-brasao.png`, `alt="Brasão da AAA XXVI DE NOVEMBRO"`, sem `farol-logo.png`), acentos `#071C30`, `#F5EEDD` e `#28D7D1`, tabelas `max-width:600px`, escape XSS em todos os campos (inclusive quadro, prazo, responsável e resumo), ausência de campos virando `a definir`, formatação de data ISO para `DD/MM/AAAA`, botão direto para o item, rodapé `Farol · AAA XXVI DE NOVEMBRO`, instrução de desligamento em **Configurações → Notificações por e-mail**, `reply_to` preservado, renderização móvel sem rolagem horizontal e modo sem imagens em Playwright. Teste SSR em `tests/email-settings.test.ts` comprova o estado neutro `Verificando configuração…` antes da resposta de `/email` e a transição adequada em cada estado.

Execução local aprovada: **220 unitários** (34 arquivos), **15 regras** no emulador Firestore isolado (porta `18094`), **84 e2e** desktop/celular, **38 acessibilidade** e **15 PWA** (3 ignorados por perfil), além de build (`tsc --noEmit && vite build`) e `wrangler deploy --dry-run`. O asset `/brand/aaaclp-brasao.png` e o layout final foram conferidos visualmente em capturas desktop e celular; os testes com Resend mockado não comprovam entrega real nem aparência nos clientes de e-mail da mesa. Nenhum e-mail real foi enviado nos testes.

Passos manuais e manutenção: [EMAIL.md](EMAIL.md). Nenhum resultado automatizado comprova entregabilidade ou valida as contas reais.

## Conector e Agenda por diretoria — publicação de 27/12/2026

Publicado o commit `7e1d996f929812d0bd042cddc6ce4f383851abfff34c990829753a142d6cc5e7` pelo [pipeline 52190625222](https://github.com/contatoaaaclp-design/gestao/actions/runs/52190625222), concluído com sucesso. O artefato testado foi publicado em 27/12/2026 às 20h54 de São Paulo. Conferência pública posterior: `/api/v1/version` e `/version.json` devolveram o mesmo commit; `/api/v1/status` informou configuração ativa; `/app`, `/demo` e `/manifest.webmanifest` responderam 200. OpenAPI 1.3.0 expõe listagem/edição de propostas, grupos, pessoas, feed e resumo. `/connector/permissions` e `/connector/health` recusaram consulta sem credencial (401).

CI aprovado: **260 unitários/de servidor**, **15 regras/transporte REST no emulador**, **110 e2e desktop/celular**, **38 acessibilidade** e **15 PWA**, além de build, dry-run e comparação do artefato. O primeiro pipeline bloqueou o deploy por chave vazia em agrupamentos sem atribuição; a correção usa prefixo reversível no armazenamento, preservando o contrato da API, e foi validada no transporte real emulado com e sem pessoa/diretoria. Nenhuma regra de segurança foi flexibilizada.

Não houve criação de proposta de teste, backfill de resumos ou alteração manual de evento institucional no smoke de produção. A execução não comprova envio/migração em contas Google reais nem consumo faturado em produção. Fluxos implementados, limites, teste de homologação e etapas ainda pendentes estão em [Melhorias das diretorias](MELHORIAS-DIRETORIAS-2026-12-26.md).

## Reatribuição entre diretorias — validação local de 28/12/2026

Implementado o fluxo de proposta com somente `department` em quadros compartilhados: a origem propõe pela tela ou pelo conector, o destino confirma/recusa e a decisão avisa o proponente. A troca e a decisão são gravadas atomicamente, com controle de versão do item e da proposta. A mesa mantém confirmação, recusa e alteração direta. Alterações adicionais continuam exigindo a diretoria atual; a exceção não se aplica a Atas, Financeiro, registros gerenciados ou quadros em leitura. A validade permanece em sete dias e a aprovação exige sessão humana. Credenciais Muse continuam sendo revalidadas; propostas da tela revalidam a conta e as permissões da origem.

Responsável antigo de outra diretoria é preservado sem manter permissão de edição da origem nem desviar a Agenda para ela. Edição parcial posterior mantém a diretoria do destino. A criação e a troca de responsável continuam derivando sua diretoria quando necessário. O fluxo completo Marketing → Produtos foi verificado com e sem pessoa responsável, incluindo retirada do evento anterior antes da criação do novo e repetição idempotente da confirmação.

Verificação final local aprovada: **272 unitários/de servidor** (37 arquivos), **15 regras/transporte REST** no emulador Firestore `demo-gestao`, **116 E2E** desktop/celular, **38 acessibilidade** e **15 PWA** (3 ignorados por perfil), além de build TypeScript/Vite e `wrangler deploy --dry-run`. Comandos finais: `npm test -- --maxWorkers=4`, `npm run build`, `npm run check:worker`, emulador com `npm run test:rules`, `npm run test:e2e -- --workers=2 --timeout=60000`, `npm run test:a11y -- --workers=2` e `npm run test:pwa -- --workers=2`.

A primeira execução E2E teve timeout no teste móvel de PDF de ofícios; ele passou isoladamente e na repetição completa com menor concorrência. A acessibilidade foi repetida em sequência após a primeira tentativa perder o servidor compartilhado quando os E2E terminaram. Não foram removidas verificações nem alterados limites dos arquivos de configuração. As chamadas Google foram simuladas. Esta validação é local: publicação e homologação da correção com contas reais permanecem pendentes. Nenhuma proposta de teste foi criada ou confirmada em produção, e não houve alteração de dependências ou serviços.

## Reatribuição e lixeira — publicação confirmada em 28/12/2026

Publicado o commit `294924deedf2b472e5299c6e5074eada06d7dcf75f26dbb7055bc9478911f521` pelo [pipeline 52222284471](https://github.com/contatoaaaclp-design/gestao/actions/runs/52222284471), com check e deploy concluídos com sucesso. O deploy terminou às 01h16 de São Paulo (04:16:27 UTC). A publicação reúne a transferência entre diretorias de `47f9203`, a correção da lixeira do PR #33 e o desbloqueio das duas falhas encontradas na CI.

O conflito 409 era causado por alterações sucessivas do mesmo item no mesmo milissegundo compartilharem o ID do aviso de atribuição. Agora a fila usa a identidade única da atividade gravada no mesmo commit. O teste fixa o relógio e exige dois avisos distintos, preservando as verificações de concorrência. A abertura offline agora carrega os detalhes junto com o quadro, eliminando a corrida do carregamento assíncrono; o teste local passou em três repetições por perfil, desktop e celular.

CI final aprovada: **272 unitários/de servidor**, **15 regras/transporte REST no emulador**, **120 E2E**, **38 acessibilidade** e **15 PWA** (3 ignorados por perfil), além de build, dry-run e comparação do artefato verificado. A suíte E2E usou a configuração normal da CI, sem aumentar timeout ou ignorar testes. O registro automático de STATUS foi revisado e mesclado pelo [PR #34](https://github.com/contatoaaaclp-design/gestao/pull/34).

Conferência pública após deploy: `/api/v1/version` e `/version.json` retornaram o mesmo commit publicado; `/api/v1/status` informou `configured: true`; `/app`, `/demo`, `/manifest.webmanifest` e `/api/v1/openapi.json` responderam 200; `/api/v1/connector/permissions` recusou consulta sem credencial com 401. Nenhuma proposta ou demanda real foi alterada nesta conferência. A homologação de transferência e migração de Agenda com contas reais permanece pendente; os testes automatizados usam Google simulado. PRs de dependências não foram mesclados.

## Push na primeira abertura — 28/12/2026

Cartão no topo do conteúdo autenticado, antes da tela atual, em creme/verde com borda retrô: “Os avisos do Farol, perto de você” / “Receba avisos de propostas novas e prazos da sua diretoria neste aparelho.” Botões “Ativar notificações” e “Agora não”. Não toma foco nem bloqueia a navegação. Em Configurações, a seção foi retirada da aba Dados e arquivos e colocada logo abaixo do título, com estado explícito e ação de ativar/desativar. Permissão negada recebe somente orientação nessa seção. Navegador sem PushManager/service worker ou contexto seguro não recebe convite, chamada Push ou erro. Sem login e demonstração não recebem convite.

A decisão de convite fica em `farol-push-invitation-v1` no localStorage e `farol-push-invitation-session-v1` no sessionStorage, sem identificador de conta: uma impressão por sessão, sete dias entre impressões e três no total, incluindo cartões abandonados. Dispensa, recarga e troca de conta não reiniciam o limite; outro navegador/aparelho decide separadamente. Relógio atrasado não antecipa convite. Armazenamento indisponível/inválido suprime o convite e preserva ativação manual. Limpar os dados do navegador reinicia essa preferência, como qualquer decisão local.

O pedido nativo é chamado diretamente no gesto do botão, antes de outros awaits. Só depois da permissão concedida o fluxo existente obtém/cria a inscrição e faz POST em `/push`; a confirmação só aparece após sucesso no servidor. Falha deixa Configurações em Desativado e permite tentar novamente sem pedir permissão concedida de novo. Desativar usa o DELETE e unsubscribe já existentes. GET `/push` agora informa também o endpoint registrado da própria conta, autenticado e sem cache, para comparar com a inscrição local: uma leitura adicional de `pushSubscriptions/{uid}` ao abrir o espaço, sem polling ou nova coleção. Os endpoints não são gravados na preferência de convite. O envio permanece um aparelho por conta, sem alterar destinatários, agendamento, conteúdo, escopos ou confirmação humana de propostas Muse. Não houve alteração de dependência, regra Firestore ou credencial.

Verificação local completa em Node **24.24.0** / Java **21**: **280 unitários/de servidor em 38 arquivos**, incluindo oito novos casos da regra de convite/consulta de inscrição; **15 regras/transporte REST** em emulador `demo-gestao`; **140 E2E** (20 novos, dez cenários por perfil desktop/celular); **38 acessibilidade**; **15 PWA** aprovados, **3 exclusões preexistentes por perfil**; TypeScript/Vite e `check:worker` / `wrangler deploy --dry-run` aprovados. E2E com timeout original de 30 segundos e dois workers; cartão inspecionado visualmente em desktop e celular. Sem aumento de timeout, nova exclusão ou redução de cobertura. Logs locais: `artifacts/push-*.log`.

Os E2E usam componentes reais do app e transportes Firebase/API e APIs Push simulados, sem conta institucional ou envio real. Cobrem: primeira abertura sem pedido nativo automático; ativação pelo teclado com gesto ativo, subscribe e POST únicos; dispensa/recarga/intervalo de seis e sete dias/teto de três; permissão concedida e inscrição registrada sem cartão, desativação DELETE/unsubscribe; inscrição só local sem falso estado ativo, registro sem novo pedido nativo; negada com orientação e sem repetição; falta de PushManager ou service worker sem erro; POST falhando sem falsa confirmação e repetição manual; serviço sem chaves e abertura anônima sem convite. Axe no cartão não encontrou violações graves/críticas; foco pelo teclado verificado. As primeiras execuções apontaram mocks incompletos de eventos do service worker e preferências de e-mail: corrigidos no teste e os 20 casos repetidos com sucesso, sem modificar os fluxos de produção para acomodar o mock.

Homologação final com Vinícius, após a publicação: no celular, abrir o Farol instalado e entrar na conta; com permissão ainda não decidida, conferir o cartão no topo; tocar Ativar notificações, permitir no diálogo do aparelho e conferir a confirmação e “Ativo neste aparelho” no topo de Configurações. Se já negou, seguir a orientação de liberação ali e reabrir o app. “Agora não” deve fechar sem atrapalhar o uso, sem retorno na mesma sessão e por pelo menos sete dias; depois da terceira impressão, usar somente Configurações. No iPhone, abrir pelo ícone instalado na tela inicial. Entrega real, integração com o diálogo nativo do Safari/aparelho e uso assistivo por pessoa permanecem pendentes; a simulação automatizada não os substitui. CI, publicação e smoke público ainda pendentes neste registro.

## Convite Push — CI, publicação e smoke confirmados em 28/12/2026

CI do [PR #36](https://github.com/contatoaaaclp-design/gestao/pull/36) aprovada na [segunda tentativa 52288492725](https://github.com/contatoaaaclp-design/gestao/actions/runs/52288492725/attempts/2). A primeira aprovou todas as suítes, mas o download do artefato `18046614040` retornou “None of the provided artifact IDs were found” imediatamente após upload. A API confirmou o mesmo ID em `verified-dist`, não expirado. Reexecução normal do job repetiu os testes e a comparação com sucesso; nenhuma alteração de código, cobertura, timeout ou workflow foi usada para contornar a falha de transporte.

Após merge, o [pipeline da main 52290005379](https://github.com/contatoaaaclp-design/gestao/actions/runs/52290005379) aprovou novamente **280 unitários/de servidor (38 arquivos), 15 regras/transporte REST no emulador, 140 E2E desktop/celular, 38 acessibilidade e 15 PWA (3 exclusões preexistentes)**, build TypeScript/Vite, dry-run Worker e upload/download/comparação do artefato. Publicado automaticamente em **28/12/2026 às 09h02 de São Paulo** (12:02:09 UTC), commit `629639a403a81d014979e653b2791aafad4287a993632dbbea8924332e1398da`, Worker `0e25dbda-dcca-4e94-ba40-60a9300357ef`. Dry-run: **1504.87 KiB**, gzip **286.90 KiB**. Logs locais: `artifacts/push-ci-final.log` e `artifacts/push-publish.log`.

Smoke público às **09h02** (12:02:39 UTC): `/version.json` e `/api/v1/version` no mesmo commit esperado; status configurado, `/app`, `/demo`, manifesto, service worker e JS 200; convite e ações encontrados no bundle principal, estados Ativo neste aparelho/Desativado/Bloqueado pelo navegador encontrados no chunk de Configurações; `/api/v1/push` retornou 401 sem credencial. Todos os itens do relatório `artifacts/push-smoke-20261228.json` aprovados. Sem inscrição, envio Push real, alteração de preferência ou leitura autenticada de dado institucional em produção. Publicação e smoke público concluídos; homologação real por Vinícius permanece pendente, com o roteiro acima.

## Entrega Push — homologação e diagnóstico de 28/12/2026

Vinícius confirmou **Ativo neste aparelho** no PWA Android. Proposta de teste para revisão da mesa em `marine-2027-atas`, ID `dea3d6ebe2f139f1cca90a40a71886a21f297d9bb1167e6d8de019cbbb4eaf0f`, criada via conector às **09h18min31s**, sem confirmar o item. App fechado sem Forçar parada, sem ativar outro aparelho durante a observação. Ausência de notificação foi informada após a rodada prevista de 09h22.

Leitura autenticada limitada à proposta/aviso, quadro, conta e inscrição correspondentes: proposta pendente; aviso para a conta admin ativa da mesa, com acesso e revisão permitidos; inscrição FCM presente, endpoint permitido e formatos de chave esperados. Às 09h25 havia uma tentativa, às 09h32 duas, ambas com aviso ainda pendente. O envio atual é uma notificação por rodada de oito minutos. Não foi constatada ausência de destinatário da mesa nem ausência de inscrição neste teste. Relatórios locais ignorados pelo Git: `artifacts/push-real-test-20261228.json` e `artifacts/push-real-diagnosis-*-20261228.json`, sem chaves ou endpoint completo.

Sondagens controladas do mesmo aviso: às **09h27min55s**, FCM 403 com “invalid JWT provided”; às **09h29min47s**, FCM 201 usando `jose` já instalado; às **09h30min36s**, `jose` também aceito com iat; às **09h31min43s**, a biblioteca original também recebeu 201. Não é correto concluir que iat ou o assinador original são isoladamente a causa. Verificação funcional por APIs estabelecidas confirmou par VAPID local consistente, assinatura verificável, audiência/expiração/formato esperados e relógios com diferença aproximada de dois segundos. Nenhuma chave foi alterada ou registrada em logs. Evidências: `artifacts/push-provider-*-20261228.json` e `artifacts/push-vapid-check-20261228.json`.

**Recebimento real confirmado por Vinícius com o app fechado após a sondagem aceita de 09h29min47s.** Essa confirmação prova o caminho direto até o Android, mas as duas tentativas automáticas permaneciam sem sucesso e a causa no runtime ainda não estava observável. As sondagens diretas foram encerradas, sem marcar artificialmente o aviso como entregue ou reiniciar tentativas. Solicitada recusa da proposta de teste, sem criar o item.

Instrumentação mínima em `flushPush`: grava `pushLastAttemptAt`, `pushLastResult`, `pushLastHttpStatus`, `pushLastFailureStage` e classe de erro de uma lista limitada, junto da gravação já existente no aviso. Não persiste mensagens de exceção, resposta do provedor, autorização, chaves ou endpoint. Distingue construção do payload, transporte, rejeição HTTP, aceite e assinatura vencida; preserva filtro de destinatários, conteúdo, TTL, cron, remoção 404/410 e limite de três tentativas. Cinco regressões novas cobrem 403 sem falsa entrega/remoção, erro de payload sem vazar segredo, falha de rede na terceira tentativa, aceite para a mesa e limpeza 410. **285 unitários/servidor em 39 arquivos** e TypeScript aprovados localmente; demais suítes serão executadas integralmente pela CI. Não declarar a causa raiz corrigida ou homologação automática concluída antes da evidência do Worker real e de novo teste sem sondagem direta.

## Push automático — causa reproduzida no runtime, 28/12/2026

Instrumentação publicada normalmente pelo [PR #42](https://github.com/contatoaaaclp-design/gestao/pull/42), commit `c4a66573eab3770516b98bb0156845398e0b7d25e7e562a12869145c2b877758`, pipeline [52297407191](https://github.com/contatoaaaclp-design/gestao/actions/runs/52297407191). CI completa: **285 unitários/servidor, 15 regras, 140 E2E, 38 acessibilidade e 15 PWA (3 exclusões preexistentes)**, build, dry-run e comparação do artefato aprovados. Smoke público às 09h49: 19/19 itens aprovados em `artifacts/push-delivery-diagnostic-smoke-20261228.json`. O registro inclui também somente códigos limitados do provedor e data HTTP válida, sem persistir seu corpo de resposta. O primeiro teste foi recusado e conferido por Vinícius na API como rejected, sem criar o item.

Segundo teste criado pelo conector às **09h51min25s**, proposta `3e64c1cfa144f03420dd4cd3f777ec19cd24d5262ca0272b443d56eb4f9f3f13`, no mesmo quadro/conta e mesma inscrição. App fechado, nenhuma ativação em outro aparelho e **nenhuma sondagem direta neste teste**. Aviso era o primeiro da fila, com zero tentativas antes da rodada. Na rodada de 09h54: `pushLastAttemptAt=2026-12-28T12:54:40.601Z`, `pushLastResult=retry`, `pushLastFailureStage=request`, `pushLastErrorName=TypeError`, `pushLastHttpStatus=null`. Payload construído; não houve resposta de provedor nessa tentativa. Evidência local: `artifacts/push-real-diagnosis-3e64c1cf-20261228.json`.

Reprodução com dados sintéticos no **workerd real**, compatibilidade `2026-12-19` igual à produção: `redirect: "error"` lança `TypeError: Invalid redirect value. Use "follow" or "manual". To use "error", enable the fetch_redirect_error compatibility flag.` A configuração não habilita essa flag. `redirect: "manual"` recebeu 201 do serviço local de teste. Nenhuma rede externa foi usada nessa reprodução (`artifacts/push-fetch-runtime-20261228.json`). A montagem e verificação funcional do payload também passaram no workerd com as chaves locais, sem envio externo (`artifacts/push-workerd-check-20261228.json`). As rejeições JWT observadas na sondagem Node são evidência separada e não explicam o TypeError anterior ao HTTP no Worker.

Correção em `worker/push.ts`: **manual**, preservando a intenção de não seguir redirecionamentos nem encaminhar autorização a outro host; 3xx permanece falha/repetição conforme a política existente. Nenhuma mudança de chave, credencial, algoritmo/biblioteca de assinatura, destinatário, texto, TTL, cron ou confirmação de proposta. `tests/push-runtime.test.ts` executa o `flushPush` de produção dentro do workerd, com criptografia real e provedor local isolado: duas regressões falham antes da correção e passam depois; 201 finaliza o aviso da mesa e 302 não causa segunda chamada ao host do Location. Usa as ferramentas já presentes no lockfile, sem dependência nova, timeout maior ou exclusão de teste. **287 unitários/servidor em 40 arquivos** aprovados localmente; TypeScript aprovado. Teste automático final no Android e publicação da correção ainda pendentes; não confundir com o recebimento por sondagem direta já confirmado.

## Revalidação de estado e renovação manual da inscrição — 28/12/2026

Verificação adicional reproduziu estado Ativo obsoleto quando o servidor já havia removido a inscrição: o contexto anterior só consultava `/push` na montagem inicial. `DevicePush` agora consulta novamente ao retornar o foco da janela; `PushSettings` pede a revalidação ao montar. As consultas são por evento, sem polling, e evitam corrida com ativação/desativação em andamento. A tela passa por Verificando e só volta a Ativo após conferir permissão concedida e correspondência das inscrições. Erro na consulta não conserva Ativo presumido.

Se a inscrição local existe mas não corresponde à registrada no servidor, o clique explícito de ativação cancela a inscrição local e obtém uma nova antes de registrar, evitando reintroduzir um endpoint removido após 404/410. Não há renovação automática nem novo pedido nativo se a permissão já está concedida. VAPID, credenciais de conta/conector, destinatários e modelo de um aparelho por conta foram preservados. O convite da primeira abertura não foi refeito: textos, sete dias, teto de três e dispensa por sessão permanecem.

Quatro E2E novos (dois cenários por perfil) cobrem retorno a Configurações depois de remoção no servidor, renovação com unsubscribe/subscribe e POST sem novo pedido nativo, e retorno de foco sem conservar Ativo antigo. Antes da correção, três verificações mostraram o estado obsoleto; um caso móvel também exigiu corrigir seletor de navegação oculto para o botão acessível Gestão do trabalho, sem alterar o produto. Depois, **24/24 cenários de Push** passaram, preservando os vinte anteriores. Logs: `artifacts/push-status-before.log`, `artifacts/push-status-final.log`, `artifacts/push-status-renewal.log`. TypeScript aprovado; suíte integral ampliada para **144 E2E**, a repetir na CI, com 287 unitários, 15 regras, 38 acessibilidade e 15 PWA como base atual. Sem aumentar timeout ou ignorar teste. O segundo teste real foi recusado, item não confirmado e estado rejected conferido na API pelo usuário, com busca TESTE PUSH vazia na caixa. Publicação da revalidação e homologação automática final ainda pendentes.

## Push — publicação e recebimento automático real confirmados em 28/12/2026

Correção do transporte publicada pelo [PR #44](https://github.com/contatoaaaclp-design/gestao/pull/44), commit `3fb7315b28a7c5095a1f9fbe4f939643e4490468d08cf1e7040064c78f28fe18`, [pipeline 52301159816](https://github.com/contatoaaaclp-design/gestao/actions/runs/52301159816), às **10h11min51s de São Paulo** (13:11:51 UTC), Worker `1187a745-5e3a-453b-b092-89f0741bf184`. CI completa: 287 unitários, 15 regras, 140 E2E, 38 acessibilidade, 15 PWA e 3 exclusões preexistentes, build/dry-run e comparação do artefato aprovados. O diagnóstico precedente do PR #42 foi publicado às 09h49min02s pelo pipeline 52297407191, sem declarar correção antes da evidência do runtime.

Revalidação/renovação publicada pelo [PR #45](https://github.com/contatoaaaclp-design/gestao/pull/45), commit `2e9effdeb6ee74587f5b5d18d9c1c06262a0e73ad4125a9f6c556083d65c0bee`, [pipeline 52303173583](https://github.com/contatoaaaclp-design/gestao/actions/runs/52303173583), às **10h23min56s** (13:23:56 UTC), Worker `19a23d2f-2cd4-4803-9786-626bac53df7f`. Suíte final integral: **287 unitários/servidor em 40 arquivos; 15 regras/transporte REST em emulador; 144 E2E desktop/celular; 38 acessibilidade; 15 PWA aprovados e 3 exclusões já existentes por perfil**, além de TypeScript/Vite, dry-run e upload/download/comparação do artefato. Sem timeout maior, nova exclusão ou redução de cobertura. Logs locais: `artifacts/push-status-ci.log` e `artifacts/push-status-publish.log`.

Smoke público final às **13h52min54s**: 19/19 itens aprovados, frontend/API no commit 2e9effd, rotas e arquivos públicos 200 e `/api/v1/push` recusando anônimo com 401. O convite, suas ações e os três estados de Configurações foram encontrados nos bundles. Evidência: `artifacts/push-final-smoke-20261228.json`. Nenhum deploy manual, chave rotacionada, credencial nova ou serviço/dependência adicional. O modo manual mantém a recusa a redirects 3xx; a reprodução no runtime e o teste de segundo host comprovam essa proteção.

**Homologação automática final real:** proposta `f6f547b9b5f8cb2585a5bbac9aba3e335edc071e23da513b22a60321fefc4c05`, criada pelo conector para a mesa em `marine-2027-atas` às **13h54min34s** (16:54:34.201 UTC), com PWA Android fechado e sem ativar outro aparelho. Nenhuma sondagem direta neste teste. O cron a processou às **13h54min43s** (16:54:43.476 UTC), primeira tentativa, `pushLastHttpStatus=201`, `pushLastResult=accepted`, `pushState=done`, nenhuma falha e fila pendente vazia. A inscrição era a mesma, sem novo cadastro ou mudança de chaves. **Vinícius confirmou recebimento no Android com o Farol fechado nesta conversa**, após a confirmação do envio. Isso valida o fluxo conector → proposta/aviso da mesa → cron/Worker → FCM → notificação no aparelho, além dos transportes simulados. Evidência do servidor: `artifacts/push-real-diagnosis-f6f547b9-20261228.json`.

As três propostas foram conferidas na API como rejected às 13h57min06s, sem confirmar a criação de itens. Evidência: artifacts/push-test-cleanup-20261228.json. O resultado real é limitado à conta/inscrição Android testada. iPhone/Safari físico, outras contas e cenários extremos de rede/bateria não foram homologados. Repetição curta: conferir Ativo neste aparelho no PWA instalado, fechá-lo sem Forçar parada, criar uma proposta de teste pelo conector, aguardar a rodada do cron e conferir a notificação; depois recusar a proposta sem confirmar o item. Não ativar outro navegador durante o teste, pois o envio permanece um aparelho por conta. Não é necessário refazer o convite ou trocar chaves.

## Badge monocromático de notificação — 28/12/2026

Escolha explícita do usuário: manter a arte colorida e personalizar só a barra do Android. Adicionado farol simplificado em `public/icons/notification-badge.svg`, renderizado como `notification-badge-96.png` pelo script `scripts/generate-notification-badge.mjs`, usando o fluxo Chromium já empregado nas exportações do projeto. Não foi editada a arte colorida, o manifesto ou os ícones de instalação. PNG 96×96, branco com transparência, conferido também em 24 e 16 pixels; validação dos canais confirmou ausência de pixels coloridos e canto totalmente transparente. Prévia local em `artifacts/notification-badge-preview.png`.

`public/sw.js` passa a fornecer somente a opção adicional `badge`; `icon`, título, corpo, tag e clique permanecem iguais. Recurso incluído em PUBLIC_FILES e no hash de `scripts/pwa-build.ts`, para atualizar o service worker/cache junto da publicação. O teste PWA existente de recursos públicos foi ampliado para conferir tipo PNG, 96×96 e presença no cache. Não foi criado teste unitário de literal nem simulada entrega ao aparelho para declarar aparência real.

Verificações locais: TypeScript/Vite, dry-run Worker e 15 PWA aprovados, 3 exclusões anteriores por perfil. Logs `artifacts/badge-build.log`, `artifacts/badge-worker.log`, `artifacts/badge-pwa.log`. A CI repetirá as demais suítes antes da publicação normal. O Android/navegador pode ignorar ou adaptar o badge; não é possível impor cor ou layout da barra. Referência: [Notification.badge — MDN](https://developer.mozilla.org/en-US/docs/Web/API/Notification/badge). Confirmar a aparência física numa notificação nova após atualizar o app; notificações já mostradas não são redesenhadas. Nenhuma proposta ou Push real de teste foi criado nesta tarefa.

### Badge publicado e limite do registro automático

[PR #48](https://github.com/contatoaaaclp-design/gestao/pull/48) publicado pelo pipeline [52346885832](https://github.com/contatoaaaclp-design/gestao/actions/runs/52346885832), commit `95c934ea7cc7d8f103334a6be4879496e8c82a22a596251ca962ca57df489959`. Job check aprovado: suíte integral, build, dry-run e comparação do artefato. Smoke às 14h30min09s, `artifacts/badge-smoke-20261228.json`: frontend/API no commit esperado, badge PNG 96×96 igual ao exportado localmente, PNG colorido 192×192 preservado byte a byte e `sw.js` com a opção badge e icon anterior. Sem entrega real de teste ou declaração de aparência já homologada no Android.

O job deploy publicou antes de falhar na etapa final de criação de PR de registro: `GraphQL: Body is too long (maximum is 65536 characters)`. O workflow usava `--body-file docs/STATUS.md`, fazendo o histórico inteiro crescer dentro da descrição. Correção pontual em `.github/workflows/ci.yml`: descrição de uma linha com commit, link da execução e referência a STATUS. O conteúdo completo continua somente no arquivo versionado, sem truncar registros e sem alterar permissões, checks, upload/download/comparação ou condições de deploy. Conferida a descrição gerada com metadados reais, abaixo do limite. Não foi criado teste de literal para essa alteração documental do workflow; sua execução normal confirmará a criação do PR. Log da falha: `artifacts/badge-deploy-failure.log`.

Duas execuções do check de PR (`52348219589`, tentativas 1 e 2) falharam apenas no download do ID recém-enviado; todas as suítes haviam passado. A API confirmou os artefatos não expirados, incluindo `18072042728` na primeira tentativa. Retentativa limitada no workflow: primeiro download pode repetir uma vez após cinco segundos; o segundo é obrigatório, com os mesmos IDs, token, caminho e verificação de digest. O diff de check continua obrigatório e o deploy segue dependendo de check aprovado e do artefato testado. Se o segundo download falhar, o job falha e não publica. Mesma proteção aplicada ao download do deploy. Nenhum teste recebeu continue-on-error, timeout maior ou exclusão. Logs: `artifacts/release-body-ci-failure.log` e `artifacts/release-body-ci-retry-failure.log`.

### Publicação final e conferência do badge

[PR #49](https://github.com/contatoaaaclp-design/gestao/pull/49) concluído; commit `6e66feae134ffd58bad6f0c896ee5a4cf9c2bf4d6d26c16982d3c920a36b6ae2` publicado automaticamente às **14h54min55s de São Paulo** (17:54:55 UTC) pelo [pipeline 52351253135](https://github.com/contatoaaaclp-design/gestao/actions/runs/52351253135), Worker `ac6a0bdd-cc00-4f53-b1e7-8daaa8dd4cf3`. Check e deploy concluíram com sucesso; registro criado pelo fluxo normal com descrição de **264 caracteres**, abaixo do limite de 65.536. Conferência local do YAML validou mesma entrada/ID nas tentativas, último download obrigatório, diff obrigatório e dependência do check preservada. Não houve fallback de artefato, permissão nova ou deploy manual.

CI final: **287 unitários/servidor, 15 regras no emulador, 144 E2E, 38 acessibilidade e 15 PWA (3 exclusões anteriores por perfil)**, TypeScript/Vite, dry-run e upload/download/comparação aprovados. Smoke público às **14h55min28s**: versões frontend/API corretas; badge PNG 96×96 e imagem colorida 192×192 com hashes iguais aos respectivos arquivos locais; `sw.js` com badge novo, icon preservado e versão de build substituída. Todos os cinco itens passaram (`artifacts/badge-workflow-smoke-20261228.json`). Log: `artifacts/badge-stable-publish.log`.

Aparência física do novo símbolo ainda não homologada no Android: não foi enviada notificação nem criada proposta de teste nesta tarefa. A prévia foi inspecionada localmente e os canais do PNG foram verificados; o sistema operacional decide a apresentação. Para conferir: abrir o Farol e usar Atualizar aplicativo se oferecido, depois observar uma notificação nova. Não é preciso reativar Push ou reinstalar para esta mudança. As imagens coloridas e o mecanismo de entrega permanecem iguais.
