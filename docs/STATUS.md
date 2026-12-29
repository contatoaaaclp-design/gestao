# Inventário e critérios de entrega

## Consolidação de dependências — 28/12/2026

Branch `chore/deps-consolidar-28-12`, baseada diretamente na main `73d58e6`, posterior a `964fcdd`. Inclui TypeScript **7.1.2**, `@types/node` **26.6.12**, Worker types **5.20261223.1**, plugin React **6.4.0**, Vite **8.4.6**, Lucide React **1.96.0** e Wrangler **4.177.0**. Lockfile regenerado com npm 10.9.8; demais dependências diretas preservadas.

Validação local em Node **24.12.0**/Java 21: **302 unitários/servidor, 15 regras em emulador isolado, 154 E2E desktop/celular, 38 acessibilidade e 15 PWA**, com três exclusões PWA preexistentes. Build TypeScript/Vite, `check:worker` e dry-run explícito aprovados; zero vulnerabilidades conhecidas na auditoria de produção e árvore npm sem peers inválidos. Nenhuma correção de fonte ou mudança de comportamento foi necessária. Configuração TypeScript original preservada, incluindo `strict` e o `skipLibCheck` preexistente; os conflitos ambientais DOM/Worker/Node já presentes na base foram reproduzidos separadamente e estão detalhados em VALIDACAO, sem afirmar ausência de colisões fora da configuração do projeto. Tipos Node 26 não autorizam APIs exclusivas desse runtime.

Destino: substituição de **#35, #38, #39, #40 e #41** pelo [PR único #54](https://github.com/contatoaaaclp-design/gestao/pull/54); encerramento dos originais somente após CI verde, com comentário de referência ao substituto e à execução aprovada. Nenhum pacote excluído ou ignore de major necessário. Nenhum merge, deploy manual, serviço pago, credencial, permissão ou dado de produção alterado. Evidências em `artifacts/deps-20261228/`; produção continua na publicação `964fcdd`.

## Resposta aos cliques e leituras após gravações — 27/12/2026

Implementado: feedback comum em `act`, com spinner, `aria-busy`, `aria-disabled` e bloqueio de nova ativação por mouse/teclado enquanto a operação estiver pendente; ambas as decisões de uma proposta ficam bloqueadas juntas. Estado acessível de processamento, confirmação ao concluir e erro visível. Ações encadeadas compartilham o bloqueio até a última terminar. O mecanismo fica fora do estado do quadro, evitando um novo render do quadro só para exibir o progresso. O formulário ItemDetail já tinha `busy` próprio, preservado. Entradas de modal/toast e cores das abas usam transições de 160 ms; movimento reduzido desativa animações, inclusive o spinner. Não havia animação contínua pesada no CSS anterior que explicasse a espera nas gravações.

Itens existentes são atualizados de forma otimista, com reversão em erro sem sobrescrever um snapshot mais recente. A resposta efetiva de `saveItem` é incorporada localmente, incluindo criações; uma resposta posterior ao logout/troca de sessão não repõe dados. As decisões de propostas só removem a proposta depois da resposta confirmada, preservando confirmação humana e erros. Aprovar/rejeitar e marcar aviso como lido não reiniciam mais a assinatura da Caixa. A chave de acesso da assinatura considera permissões, sem reagir ao `updatedAt` de conteúdo. Sinal privado, fallback de 15 minutos e suspensão em aba oculta permanecem; nenhum polling, painel, plano ou serviço novo. Configurações já carregava tokens/integrações/health em paralelo, com e-mail em efeito independente, e trocar abas não repete essas consultas.

Abrir um item já presente na assinatura autorizada evita o GET redundante do item. Links para itens ainda não carregados mantêm a consulta autenticada. Por inspeção de `authenticate`/`boardAccess`/`boardReadRoute`, o GET removido fazia três leituras pontuais (membro, quadro, item); comentários e histórico mantêm suas consultas existentes. O bundle preserva lazy loading. Os ensaios pequenos não mostraram evidência para acrescentar virtualização ou mudar a paginação existente.

**Medição reproduzível local:** `e2e/feedback.spec.ts` usa componentes e DataProvider reais, transportes Firebase/API simulados, uma gravação com atraso fixo de 600 ms e uma proposta. O antes usa `data.tsx`, `ui.tsx` e `ItemDialog.tsx` do HEAD anterior, servidos em 5174; o depois usa o workspace em 5173. O harness exercita o mecanismo comum `act`, sem o `busy` específico do formulário ItemDetail; os tempos abaixo não são uma medição anterior daquele formulário, nem de uma conta real. Uma amostra desktop por fluxo, sem inferência estatística; a demora artificial não representa latência do Firestore. Valores em ms, arredondados:

| Ação no harness | Feedback DOM antes → depois | Primeiro frame depois | Conclusão antes → depois | Documentos extras entregues por assinatura antes → depois | GET extra antes → depois |
| --- | ---: | ---: | ---: | ---: | --- |
| Mudar status | 617,0 → 0,7 | 11,1 | 617,0 → 624,1 | 0 → 0 | nenhum → nenhum |
| Salvar item | 612,9 → 1,3 | 10,9 | 612,9 → 615,7 | 0 → 0 | nenhum → nenhum |
| Confirmar proposta | 621,9 → 0,9 | 11,7 | 622,0 → 614,1 | 1 → 0 | `/inbox` → nenhum |
| Recusar proposta | 608,6 → 0,5 | 14,1 | 608,6 → 618,3 | 1 → 0 | `/inbox` → nenhum |

Os números de documentos acima são callbacks do SDK simulado, excluindo as leituras internas dos endpoints e os snapshots normais causados por gravações. A consulta redundante da Caixa removida ainda teria seu custo próprio no servidor. **Não são contagens faturadas nem uma medição da cota em produção.** O atraso de rede de 600 ms continua existindo: a melhoria comprovada é feedback imediato e remoção de consultas extras, sem alegar aceleração artificial do banco.

Navegação na demonstração, medindo o primeiro frame com DOM do destino disponível: abrir quadro 62,5 → 62,3 ms; abrir item até o modal 364,5 → 369,4 ms; trocar aba em Configurações 12,9 → 12,9 ms. Uma amostra por fluxo, 0 leituras Firestore em ambos por ser demo; sem ganho demonstrado nesses tempos. Isso não mede todo o custo de abrir um quadro autenticado. Medições iniciais com espera do Playwright foram descartadas em favor do relógio/frame dentro do navegador.

Diagnóstico apenas em desenvolvimento: `performanceSamples()` em `src/performance.ts` guarda até 300 eventos de duração da API, feedback/conclusão das ações e documentos entregues pelas assinaturas existentes. Logs não incluem tokens, IDs de registros ou conteúdo de negócio. `observe-snapshot.ts` não cria assinatura nem chamada adicional. A contagem local não equivale a faturamento (consultas vazias, cache, reconexões e leituras do servidor têm regras próprias). Medir tempos e leituras efetivas com sessões institucionais reais continua pendente.

**Validação local:** 226 unitários, 15 regras Firestore (emulador isolado 18096), 102 e2e completos, mais dois casos desktop/celular de teclado e resposta posterior ao logout; 38 acessibilidade; 15 PWA aprovados e 3 ignorados conforme perfil; TypeScript/build e dry-run Worker aprovados. A primeira rodada e2e revelou um conflito entre `act` encadeados, corrigido e coberto pelo fluxo de localização; outras falhas de artefato vieram de duas execuções compartilhando o diretório de resultados. A repetição integral usou diretório isolado e passou. Evidências locais fora do Git: `artifacts/performance-*.log`, `feedback-{before,after}-*.json`, `navigation-{before,after}.json`. A CI repetirá todos os 104 e2e finais antes de publicar.

Refinamento final: os campos que salvam ao perder foco (moeda, estimativa e capacidade) também recebem feedback. Dois testes novos de saída por Tab passaram; todos os 20 casos de feedback anteriores foram repetidos com sucesso. A CI final terá 106 e2e.

O [primeiro pipeline](https://github.com/contatoaaaclp-design/gestao/actions/runs/52179261205), commit `44b7aaa`, aprovou 226 unitários, 15 regras, 104 e2e, 38 acessibilidade e 15 PWA (3 ignorados), mas falhou ao localizar `verified-dist` pelo nome no download interno, após upload concluído. O artefato `18004211163` foi confirmado pela API REST; nenhum deploy ocorreu. O workflow passa a transmitir o ID retornado pelo upload e usar a API autenticada do próprio repositório para baixar esse artefato nos dois jobs, com permissão `actions: read`. Comparação byte a byte, validação padrão de digest, testes e dependência do deploy permanecem exigidos. Referências: [download por ID](https://github.com/actions/download-artifact#download-artifacts-by-id) e [output do upload](https://github.com/actions/upload-artifact#using-outputs).

As alterações de aprovação atômica que já estavam no workspace foram preservadas, revisadas e validadas junto desta entrega. Não foram reabertas propostas históricas, alterados dados institucionais, enviados e-mails reais ou ampliadas permissões/escopos de negócio. Homologação com contas reais permanece pendente.

**Publicado em 27/12/2026, 19h21 (São Paulo):** commit `8576ec6b56d5979cc6e93e778061a37308fd5daa4796ae575a422b8a56f12e2f`, [pipeline 52179895312](https://github.com/contatoaaaclp-design/gestao/actions/runs/52179895312), Worker `47c225f8-dc23-4123-a3a6-813dfdf1b29a`. Pipeline final aprovado: 226 unitários, 15 regras, **106 e2e**, 38 acessibilidade e 15 PWA (3 ignorados), build/dry-run, download autenticado do artefato por ID, comparação e deploy. A primeira execução não publicou; a versão final incorpora o feedback ao perder foco. Logs em `artifacts/performance-ci-final.log`.

Smoke público às **19h22 de São Paulo** confirmou frontend (`/version.json`) e API (`/api/v1/version`) no mesmo commit; home, status, OpenAPI 1.2.0, manifesto e service worker 200; `/api/v1/boards` e `/api/v1/inbox` 401 sem autenticação. Evidência: `artifacts/performance-smoke-20261227.json`. Nenhuma consulta autenticada de negócio ou gravação institucional foi executada para o smoke. Tempos autenticados, leituras faturadas por ação e homologação com contas/aparelhos reais continuam pendentes; os números locais acima não substituem essas medições.

## Proposta confirmada sem item — investigação e correção em 27/12/2026

**Achado em produção (consulta somente leitura, 18h32 de São Paulo):** a proposta real de Produtos `5d676089f391f41013250b7bc3de0a8790323b9c35e93284f39eeea0f537e1d5`, criada em 25/12 às 23h31 de São Paulo, permanece em `executing`, sem `reviewedAt` ou `executedAt`. O item esperado `muse-5d676089f391f41013250b7bc3de0a87` não foi encontrado entre os itens dos 12 quadros consultados, incluindo registros arquivados, excluídos e com grupo inválido. A única demanda correspondente encontrada é a recriada manualmente em PRODUTOS (`39fc12b0-52ba-4dd4-bcac-2166c8436afb`), com grupo válido “Aguardando terceiros”, responsável de Produtos e prazo 05/02/2027. A proposta TESTE, que estava pendente no relato original, já está `rejected`, com revisão em 26/12 às 12h48 de São Paulo. Evidência local, com dados de negócio, mantida fora do Git: `artifacts/proposal-confirmation-audit-20261227.json`.

**Causa confirmada no fluxo:** `approveProposal` gravava `executing` em um commit separado antes de executar a ação. A Caixa de entrada consulta somente `pending`; uma interrupção entre esse commit e a criação/rollback deixa a proposta invisível indefinidamente. Uma nova confirmação devolvia apenas o estado `executing`, sem retomar a ação. O estado real corresponde a essa janela de falha; o erro ou interrupção exatos da execução de 25/12 não podem ser determinados sem logs históricos. Não há evidência de criação em outro quadro, grupo inválido ou visibilidade incorreta para esta demanda.

**Correção no código:** aprovação, item, histórico, revisão do quadro, eventos de automação e sinais da Caixa passam a compartilhar o mesmo commit Firestore. A precondição da versão pendente protege confirmações concorrentes; a criação exige que o identificador ainda não exista. Não existe gravação intermediária de `executing` nem rollback separado que possa sobrescrever uma confirmação já efetivada após perda da resposta. Atualizações, comentários e renomeações também incluem a aprovação no commit da ação. A validação existente de grupo, diretoria, colunas e permissões permanece em vigor. A interface abre o quadro/item confirmado e mantém erro visível na proposta em caso de falha. Nenhum serviço pago, polling, painel ou otimização de cotas foi acrescentado; autorização do Muse e regras de e-mail/Financeiro foram preservadas.

**Dados existentes:** nenhuma escrita de produção foi realizada nesta investigação. A proposta histórica permanece em `executing`; não foi reaberta nem executada novamente, pois a demanda já foi recriada manualmente. A correção previne novas ocorrências e não migra estados históricos automaticamente.

**Validação local concluída com Node 24.12.0:** 226 unitários (34 arquivos), 15 regras no emulador Firestore isolado na porta 18092, 84 e2e, 38 acessibilidade e 15 PWA aprovados (3 ignorados conforme perfil). TypeScript, build Vite e dry-run do Worker aprovados. A regressão cobre criação em quadro de diretoria com grupo válido e responsável explícito, leitura no quadro/busca sem acentos/Minhas demandas, falha no commit preservando a proposta na Caixa, nova tentativa, resposta perdida após commit, duas confirmações concorrentes, grupo inválido e colisão de identificador. O teste de navegador nos dois perfis verifica erro persistente e proposta ainda visível quando a API não pode confirmar. Logs locais em `artifacts/proposal-fix-*.log`. Alterações locais, sem commit, push ou publicação; a versão de produção ainda precisa receber esta correção.

## Modelo profissional de e-mail transacional — 23/12/2026

Template HTML e texto puro (`emailTemplate` em `worker/email-queue.ts`) reformulado em layout institucional em tabelas com estilos inline, largura máxima de 600 px e compatibilidade com Outlook (`mso`), celular e clientes que bloqueiam imagens. Cabeçalho com o brasão colorido oficial da Atlética (`/brand/aaaclp-brasao.png`, PNG transparente 256×256 derivado da arte oficial enviada pela mesa, mantendo `/letterhead/aaaclp.png` intacto para os ofícios em PDF), sem usar o símbolo do Farol/Gestão Marine como marca do e-mail. Paleta Gestão Marine apenas como acento (`#071C30`, `#F5EEDD`, `#28D7D1`). Corpo com título claro, contagem de itens agrupados, cartões com Quadro, Item, Prazo (formatado em `DD/MM/AAAA` quando ISO), Responsável (campos ausentes viram `a definir`), resumo semanal quando houver e botão direto para o item no Farol. Rodapé com assinatura `Farol · AAA XXVI DE NOVEMBRO`, instrução de desligamento em **Configurações → Notificações por e-mail** e aviso de respostas para `contato.aaaclp@gmail.com`.

Ajuste de interface em `src/EmailSettings.tsx`: exibe `Verificando configuração…` enquanto `/email` não responde (e mensagem neutra em caso de erro), evitando o falso aviso de configuração pendente ao abrir Configurações. Sem novo polling, sem leituras extras no Firestore, sem painel de cota e sem alteração de Resend, categorias, padrões, janela de 15 minutos, tetos (100/dia e 3.000/mês) ou regras de privacidade.

Validação local: **220 unitários** (34 arquivos), **15 regras** em emulador isolado (porta 18094), **84 e2e**, **38 acessibilidade** e **15 PWA** aprovados (3 ignorados por perfil); build e `check:worker` aprovados. Todos os envios de teste usam Resend mockado; nenhum e-mail real foi disparado. A publicação pelo pipeline (`main`) e a verificação pública serão registradas após conclusão do run. Detalhes e pendências de homologação real em [EMAIL.md](EMAIL.md) e [VALIDACAO.md](VALIDACAO.md).

## Página pública de privacidade — 23/12/2026

Criada `/privacidade` como HTML estático, sem JavaScript, autenticação, carregamento do aplicativo ou consultas Firestore. Inclui logo institucional, acentos Marine, visual responsivo, data de vigência e conteúdo em português sobre responsável/contato, dados tratados, integração Google opcional e seus quatro escopos, tokens e desconexão, Resend, operadores, retenção, direitos e armazenamento local. Registros institucionais não prometem exclusão automática ao fim da gestão. Links na entrada (inclusive `/app`) e em Configurações. Branding OAuth documentado em [GOOGLE.md](GOOGLE.md); o preenchimento no console Google permanece manual.

Cobertura nova: página acessível com JavaScript desligado e sem requisições a serviços de dados nos dois perfis, links de entrada/Configurações, delegação pública ao Static Assets antes de qualquer acesso Firestore e auditoria axe da página em desktop/celular. O [pipeline 51315253501](https://github.com/contatoaaaclp-design/gestao/actions/runs/51315253501) aprovou toda a suíte em Node 24 (**216 unitários, 15 regras, 82 e2e, 38 acessibilidade e 15 PWA**, com três PWA ignorados conforme perfil) e publicou `cf46fc3` em **23/12/2026 às 08h02 de São Paulo**. Worker `feffb4ca-627e-4d22-91e8-7ea6450d5bae`; registro automático no [PR #28](https://github.com/contatoaaaclp-design/gestao/pull/28). Login, escopos Google, e-mail, Muse, regras e agendamentos não foram alterados.

Conferência pública em 23/12/2026: `https://farol.aaaclp.com/privacidade` retorna HTML 200 estático sem `<script>`, com logo `/letterhead/aaaclp.png` (200), data de vigência e conteúdo completo; `https://gestao.aaaclp.com/privacidade` redireciona (308) para o domínio oficial; `/version.json` e `/api/v1/version` confirmam o mesmo commit `cf46fc3`. Preencher nome Farol, página inicial, URL de privacidade e e-mail do desenvolvedor no console Google permanece tarefa manual.

## Google Agenda e Drive — 23/12/2026

Implementados: OAuth por conta com identidade verificada, estado de uso único/PKCE, acesso offline e somente identidade, `calendar.events` e `drive.file`; tokens cifrados no backend, revogação e reconexão sem loop. Configurações mostra conta e última sincronização por serviço. Itens oferecem vínculo explícito com Agenda (dia inteiro, atualização/exclusão pelo scanner existente), arquivo privado no Drive da conta responsável e exportação de ata `.txt` com confirmação da mesa em Farol / Gestão 2026 ou 2027. IDs persistidos evitam duplicação em retry/redeploy. Nenhuma permissão de compartilhamento é criada, e propostas de 2027 não geram eventos automaticamente. Login Firebase, Muse e as quatro fases são preservados; novos consentimentos não pedem Gmail, Contatos ou Drive completo.

Não há polling ou consulta global nova. O scanner usa os itens já lidos e somente vínculos alterados acionam operações de integração; credenciais, permissões e precondições são consultadas apenas quando necessário para executar essas ações. Não entrou painel ou otimização adicional de cotas. Procedimentos, limites e checklist em [GOOGLE.md](GOOGLE.md).

Validação automatizada local: 215 unitários (17 específicos Google), 15 regras no emulador, 78 de navegador, 36 de acessibilidade e 15 PWA aprovados, com três PWA não aplicáveis ignorados; build e dry-run aprovados, Google totalmente mockado. O [pipeline 51244829263](https://github.com/contatoaaaclp-design/gestao/actions/runs/51244829263) repetiu a suíte integral em Node 24 com sucesso e publicou `4b4f0ed` em **23/12/2026 às 01h16 de São Paulo**. Worker `52ebbf6b-a41c-45d0-8a13-26a79d780db0`; registro automático no [PR #27](https://github.com/contatoaaaclp-design/gestao/pull/27), também incorporado ao fim deste arquivo. A primeira execução local de navegador detectou texto novo com acentuação inválida; corrigido e a suíte completa repetida com sucesso nos dois perfis. A porta 8080 ocupada foi preservada; as regras passaram em emulador isolado na porta 8188.

Smoke público em 23/12/2026: API e frontend informam o mesmo commit; status, OpenAPI, manifesto e service worker retornam 200. Status privado, início OAuth e ações Google de Agenda/Drive retornam 401 sem autenticação. Evidência local: `artifacts/google-production-smoke.json`. Nenhuma leitura autenticada de negócio ou escrita Google foi realizada nessa conferência.

Pendente manual: conferir projeto Google Cloud sem billing, APIs Calendar/Drive, consentimento externo em produção e credencial web. O projeto anterior já está documentado; os nomes dos segredos GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET e INTEGRATION_KEY foram confirmados no Worker, sem leitura de valores ou substituição. Reaproveitar essa configuração e ajustar apenas o necessário. Conexão, eventos, uploads, privacidade, revogação e reconexão nas seis contas reais só podem ser homologados após esses passos. Nenhum projeto, faturamento, segredo ou dado Google real foi alterado nesta implementação.

## E-mail transacional Resend — 23/12/2026

Implementados: configuração exclusiva no servidor, status/preferências por conta e teste administrativo; propostas Muse, atribuições, prazos em um dia/vencidos, resumo revisado após fechamento e encaminhamentos separados por diretoria. Outbox atômico no fluxo existente e fila durável SQLite no Workers Free, agrupamento de 15 minutos, limites conservadores de 100/dia e 3.000/mês, backoff, deduplicação entre redeploys e retenção visível de entregas incertas. Permissões e preferências reavaliadas, Financeiro exclusivo da mesa. Nenhum polling ou consulta Firestore adicional para compor mensagens; o espelho usa dados já lidos e alterações feitas pelo Worker. Manutenção explícita de permissões pode reconciliar apenas documentos suspensos.

Verificação local: 198 unitários, 14 regras no emulador, 74 e2e (um timeout no PDF móvel passou na repetição isolada), 36 acessibilidade, 15 PWA aprovados e três PWA ignorados conforme perfil. Build e dry-run aprovados. Fila também executada em runtime local Cloudflare com armazenamento SQLite e Resend mockado; nenhum e-mail real foi enviado. O [pipeline 51235828327](https://github.com/contatoaaaclp-design/gestao/actions/runs/51235828327) repetiu toda a suíte com sucesso, incluindo os 74 e2e sem repetição, e publicou `af08702` em 23/12/2026 às 00h20 de São Paulo. Versão Cloudflare: `51a8034b-35e0-4739-a83e-f10cec49c711`. Frontend atualizado e API confirmados às 00h21; rotas de e-mail retornaram 401 sem autenticação. O [PR automático #26](https://github.com/contatoaaaclp-design/gestao/pull/26) mantém o registro original do pipeline; a entrada também foi incorporada neste arquivo.

Pendente com a mesa: criar conta Resend Free, verificar DNS/domínio, guardar a API key no segredo do Worker, conferir destinatários e receber o teste/proposta reais. Nenhum plano pago ou DNS foi alterado. Procedimento, limitações de idempotência do provedor e manutenção em [EMAIL.md](EMAIL.md). Entregabilidade e homologação das contas reais permanecem pendentes.

Revisão documental: **21/12/2026**, com base no código e nos registros existentes. O histórico de publicações abaixo não é uma consulta em tempo real à produção. Para desenvolvimento e verificação local, consulte [DESENVOLVIMENTO.md](DESENVOLVIMENTO.md).

A configuração de produção atual da AAACLP está em [Gestão Marine 2027](MARINE-2027.md), com permissões de diretoria/mesa, os 73 itens importados e os critérios de conferência. O inventário genérico abaixo descreve a base preservada, incluindo módulos disponíveis na demonstração.

Código implementado não significa integração de produção validada. O projeto inicial é uma implementação própria; nenhuma parte do código privado ou da identidade do monday foi obtida.

Evolução em execução: [melhorias de 22/12/2026](PLANO-FASES-2026-12-22.md). A Fase 1 acrescenta painel pessoal, receitas de até três ações, reprogramação revisada, localização, links de leitura e cache offline. Os limites da tabela inicial abaixo descrevem a versão anterior; a especificação e as evidências novas estão no registro da Fase 1 ao final deste documento.

| Área             | Implementado                                                                                                                                                        | Limite / validação necessária                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Página pública   | Identidade Farol, apresentação, quatro produtos e entrada | Produção usa `farol.aaaclp.com`; Worker mantém o nome técnico `gestao` |
| Acesso           | Google, convites, administrador/membro, equipes, quadros privados e da empresa                                                                                      | Publicar regras/índices; testar usuários reais e suspensão                                                                |
| Organização      | Espaço e pasta por quadro, favoritos, modelos por módulo e cópia de estrutura                                                                                       | Espaços/pastas organizam; as permissões são definidas no quadro e nas equipes                                             |
| Quadros          | Tabela editável, grupos, subtarefas, lotes, filtros, ordenação, agrupamento e preferências locais                                                                   | 40 colunas; um nível de subtarefa; tabela começa com 100 itens e permite carregar mais                                    |
| Colunas          | Texto, número/moeda, data, checkbox, link, fórmula, relações e espelho                                                                                              | Fórmulas aritméticas; cinco relações por quadro, uma referência por célula; seleção relacionada de até 100 itens recentes |
| Visualizações    | Tabela, Kanban, calendário, Gantt e caminho crítico                                                                                                                 | Gantt mostra datas planejadas; não reprograma sucessores automaticamente                                                  |
| Trabalho pessoal | Consulta de tarefas atribuídas em todos os quadros acessíveis                                                                                                       | Até 1.000 tarefas por quadro; atualização manual                                                                          |
| Relatórios       | Status, responsáveis, tempo, carga, portfólio agregado entre quadros                                                                                                | Painel local usa seleção carregada; portfólio consulta agregações completas                                               |
| Colaboração      | Comentários, menções pelo nome completo, histórico e documentos Yjs                                                                                                 | Documentos de texto com salvamento explícito e mesclagem; não é editor rico tipo Office                                   |
| Arquivos         | Upload privado, validação de tamanho e URL temporária                                                                                                               | 10 MB por arquivo; depende de bucket configurado e cota disponível                                                        |
| Formulários      | Entrada pública e revogação de link                                                                                                                                 | Campos de assunto/descrição; limitação por IP; sem construtor visual de formulários nesta versão                          |
| Automações       | Criação/status/prazo vencido → notificação/status; deduplicação                                                                                                     | Dez regras por quadro; sem editor de fluxos arbitrários com várias etapas                                                 |
| CRM              | Leads, contatos, empresas, oportunidades e atividades via registros configuráveis; funil, previsão, meta, proposta em texto e conversas Gmail por e-mail do contato | Consulta de conversas sob demanda; sem sequências automáticas de prospecção                                               |
| Desenvolvimento  | Tipos, épicos/histórias/bugs/releases, sprint, estimativas, roadmap Gantt, burndown e velocidade                                                                    | Sprint como campo do item; sem planejamento automático de capacidade                                                      |
| Atendimento      | Tickets, prioridades, filas, SLA por expediente, respostas rápidas, documentos/base de conhecimento, formulário e entrada Gmail                                     | Sem feriados; UTC-03 do Brasil; escalonamento notifica o responsável; sem portal de clientes                              |
| Google | OAuth por conta, Agenda vinculada ao item, Drive privado e ata `.txt` confirmada pela mesa | Novo fluxo restrito a Agenda/Drive; Gmail não é habilitado nesta etapa. Testes mockados não substituem a homologação real descrita em GOOGLE.md |
| GitHub           | OAuth, issues/PRs, fila de escrita, polling paginado e webhook assinado                                                                                             | Uma associação por repositório; validação real ainda necessária                                                           |
| Muse | Contrato OpenAPI preservado, tokens individuais, escopos/quadros e propostas com confirmação e expiração | Conexão preexistente informada pelo usuário; conferir fluxos novos com contas reais |
| Migração | Inventário, mapeamento, itens, um nível de subitens, comentários e anexos, checkpoint e relatório | Importação Marine por arquivo: 73 itens conferidos; importador genérico da API monday depende de token e mapeamento revisado. Workdocs, automações e permissões complexas exigem trabalho manual |
| Backup | Exportação paginada, rotina mensal, três cópias privadas e restauração em destino vazio | Limite de 10 MB por cópia agendada; binários e Firebase Auth precisam de cópia própria |

## PWA instalável

Implementado: manifesto, ícones comuns/maskable e Apple, botão de instalação, instruções para iPhone, tela de reconexão sem dados privados e atualização por escolha do usuário. O site segue acessível pelo navegador.

A instalação em produção requer HTTPS. Quadros e integrações precisam de internet; o cache do service worker contém somente arquivos públicos de instalação. Testes de produção em Chromium cobrem os perfis desktop, Android e iPhone; a instalação efetiva pelo Safari precisa ser confirmada em um aparelho real.

## Verificação antes de produção

- Executar a suíte e2e e os testes de servidor após mudanças.
- Publicar e testar regras com administrador, membro, equipe, usuário sem convite e acesso suspenso.
- Verificar que o usuário sem acesso não lê quadro, anexo ou credencial; revogar um token Muse e repetir a consulta.
- Testar consentimento Google, um envio confirmado, reunião, ticket recebido e desconexão.
- Testar issue/PR de um repositório de homologação, alteração local, webhook repetido e falha temporária.
- Importar um quadro de teste, retomar a execução, reconciliar contagens/comentários e baixar anexos.
- Restaurar um backup em projeto vazio e comprovar acesso aos arquivos copiados.
- Conferir cotas nos consoles e observar o tempo de processamento do cron com o volume real.

## Fora desta implementação inicial

Não estão implementados: construtor geral de workflows com múltiplos passos, editor rico de documentos, construtor visual de formulários, automação de vendas baseada em e-mail, auditoria corporativa imutável, SAML/SCIM, aplicativo móvel nativo e recursos de IA dentro do Farol. A integração escolhida de IA é com o aplicativo Muse externo.

Essas diferenças impedem classificar esta versão como uma reprodução completa de todos os planos pagos do monday. O repositório está preparado para evoluir, e os limites não são escondidos como telas demonstrativas.

## Entrega e publicação — itens 4 a 14 (21/12/2026)

Implementação no repositório, publicada conforme o registro abaixo, com validação das contas reais ainda pendente. Conferir [VALIDACAO.md](VALIDACAO.md), [DEPLOY.md](DEPLOY.md) e os procedimentos institucionais antes de publicar.

Item 4: backup mensal retomável no cron, retenção das três últimas cópias, download administrativo com data/tamanho e lembrete global para a mesa após 35 dias ou ausência de cópia. JSON inclui propostas, usuários/equipes/permissões, comentários e atividades; remove credenciais. Restauração valida caminhos e recusa destino ocupado; tamanho acima de 10 MB pausa a fila para revisão manual. [Procedimento e limites](BACKUP-E-RESTAURACAO.md). Publicação registrada abaixo; validação com contas reais pendente.

Item 5 implementado localmente: plano persistente de passagem, etapas ordenadas em lotes, auditoria, proteção contra auto-suspensão, bloqueio de novos tokens durante a passagem, convite de reativação, arquivo em leitura e clonagem sem concluídos. [Procedimento completo](TROCA-DE-GESTAO.md). Publicação registrada abaixo; validação com contas reais pendente.

Item 6 implementado localmente: avisos de proposta para revisores, resolução no contador, expiração/auditoria, lembretes Marine deduplicados por item/dia e Web Push voluntário com configuração institucional. [Operação](NOTIFICACOES.md). As funções novas ainda não foram validadas com contas reais.

Item 7: Financeiro agora abre registro de entradas/saídas para a mesa, saldo e totais mensais em BRL, filtros de período/categoria/evento e CSV filtrado. Consulta paginada completa antes do cálculo, sem saldo fictício durante carga/falha. A coleção `finance` é incluída nos backups.

Item 8: pipeline publica somente main após todos os testes, com ambiente production, artefato testado e segredos. A tela Sobre identifica build/commit; a conclusão gera STATUS e PR documental, sem loop de deploy. Credenciais e permissão Actions confirmadas na execução 50767209858, com testes, deploy e PR #10 concluídos. Conferir restrições/aprovadores nas contas reais. [Procedimento](DEPLOY.md).

Item 9 implementado: `/search` percorre quadros/itens por cursor, revalida acesso antes de ler subcoleções e pesquisa com normalização de acentos. Interface mostra resultados progressivos/cancelamento de consulta anterior. Varredura Firestore respeita lotes; não depende de serviço pago.

Item 10: calendário global reutiliza a visualização mensal existente e a paginação autorizada da busca, com prazo/reunião, origem e filtro por diretoria. Arquivo histórico não entra no calendário ativo.

Item 11: recorrência incorporada aos modelos existentes; geração paginada e atômica, frequência semanal/quinzenal/mensal e âncora mensal preservada em fevereiro. Revalida criador/responsável e ignora quadros encerrados. Oito fases do cron existente, sem infraestrutura paga.

Item 12: módulos extras ocultos por padrão na produção, com configuração administrativa persistida e auditada em organization/navigation, incluída no backup. Não altera permissões nem apaga módulos.

Item 13: axe automatizado em 12 telas/24 combinações de perfil, gate crítico na CI e relatórios JSON. Corrigidos nomes acessíveis de busca e navegação no celular. [Escopo](ACESSIBILIDADE.md).

Item 14: .github/dependabot.yml cobre npm e GitHub Actions semanalmente, com revisão/CI e limite de cinco PRs por ecossistema. Conferir ativação e permissões no repositório institucional. Itens 4–14 implementados e publicados; validação funcional com contas reais continua pendente.

## Publicação registrada

Commit: `abae537c8e9d9b110805c69d298f744fd7ec4f289a43effc592cee8bd55c937a` · publicação: 2026-12-21T05:03:40.369Z (UTC). Deploy concluído; validação funcional com contas reais continua pendente.

Verificação pós-publicação: versão do Worker `6f97d021-43f3-42f4-8a05-4376a40a35ed`; build/API/Sobre correspondem ao commit publicado. OpenAPI, proteção anônima, PWA e domínio antigo conferidos. CI do commit publicada com check aprovado; deploy automático omitido por ausência de configuração institucional. Veja [VALIDACAO.md](VALIDACAO.md) para evidências e limites.

## Publicação registrada

Commit: `8054c9148056a57c22c4501ec326551440e769482fb8ea061f3c7e1a7e906fd1` · publicação: 2026-12-21T09:14:14Z (UTC). Deploy concluído; validação funcional com contas reais continua pendente.

## Publicação registrada

Commit: `12066fc229fb1281baa1f373b4672aa4deec95933c2e01f8c2e5b8fe929590f5` · publicação: 2026-12-21T09:22:38Z (UTC). Deploy concluído; validação funcional com contas reais continua pendente.


## Formulários configuráveis — 22/12/2026

Implementado localmente: editor de campos extras e mapeamento de colunas, ordem, ajuda, obrigatoriedade, grupo, confirmação, abertura/encerramento, e-mail válido opcional, link revogável/regenerável, contagem e CSV de respostas. Cada envio guarda respostas e rótulos no item. Anexo de até 10 MB é enviado pelo servidor ao bucket privado; download continua exigindo acesso ao quadro. Honeypot, limite por IP (independente de regeneração do link), 50.000 caracteres e limite de 11 MB no corpo protegem a coleta sem serviços pagos. Um anexo por resposta.

Arquivos principais: `shared/forms.ts`, `shared/model.ts`, `worker/forms.ts`, `worker/index.ts`, `src/PublicFormSettings.tsx`, `src/BoardView.tsx`, `src/ItemDetail.tsx`, `tests/forms.test.ts`, `e2e/public-form.spec.ts`.

Verificação local do item 1: 90 testes unitários, 12 de regras Firestore em emulador isolado na porta 18089, 32 e2e existentes mais 2 do formulário (desktop/celular), 36 de acessibilidade e 12 PWA aprovados (3 cenários PWA ignorados conforme perfil); build aprovado. O e2e usa handlers reais com banco e transporte Supabase simulados; não comprova infraestrutura remota. A primeira execução axe perdeu o servidor compartilhado; repetição isolada aprovou 36/36. A porta 8080 não atendia ao emulador; usada instância na 18089.

Pendente com contas institucionais reais: mesa e Produtos configurarem e enviarem o formulário; comprovar upload/download privado no Supabase, bloqueio de Eventos e demais diretorias sem acesso, exportação, limites por IP e encerramento. Sem publicação ou validação em produção nesta execução.


## Entrega local: colunas de categoria — 22/12/2026

- Implementados `select`, `tags` e `currency`, opções com nome/cor, criação rápida de etiquetas, edição na tabela/detalhe, filtros e agrupamento por seleção na tabela/Kanban. Moeda tem formatação BRL e somas em centavos por coluna/grupo dos itens carregados, respeitando filtros.
- Renomeação/exclusão usa gravação atômica com precondições de versão para quadro, itens, modelos e histórico. Exclusão exige confirmação das contagens; conflitos exigem nova revisão. Operações permanecem sujeitas aos limites de tamanho de transação e leituras do Firestore/Worker gratuitos e falham sem gravação parcial. Propostas com uma opção já removida devem ser refeitas antes da aprovação.
- CSV, busca global, modelos, recorrências e restauração de backup antigo/novo compatíveis. Muse recebe novos valores conforme metadados do quadro, mantendo endpoints, escopo do token e propostas. Financeiro não foi substituído.
- Verificação local do item 2: unitários 97/97; regras 13/13; e2e 36/36; acessibilidade 36/36; PWA 12 aprovados e 3 ignorados conforme perfil; build e `check:worker` aprovados. Após ajustes finais de edição de moeda/agrupamento vazio, os quatro e2e dos recursos novos foram repetidos e aprovados.
- Arquivos: `shared/{model,columns,forms,muse}.ts`, `worker/{operations,columns,db,discovery,index,marine,recurrence,openapi,forms}.ts`, `src/{App,BoardView,ItemDetail,PublicFormSettings,ColumnValue,ColumnOptions}.tsx`, `src/board/{Table,Kanban}.tsx`, `src/style.css`, `tests/{columns,forms,recurrence}.test.ts`, `e2e/{categories,public-form}.spec.ts`, `rules-tests/access.test.ts` e os quatro documentos solicitados.

Sem deploy ou validação em produção. Pendências institucionais detalhadas em VALIDACAO.


## Conector Muse: autorização ampliada — 22/12/2026 (implementação local)

Credenciais agora oferecem 30/90/365 dias ou **sem expiração** (`expiresAt: null` explícito), alcance **selected** (quadros fixos) ou **all** (todos os quadros acessíveis atuais e futuros), e consulta/propostas/execução direta com exclusão. Tokens antigos mantêm alcance selecionado, validade e escopos originais. Revogação, suspensão e mudança de papel/permissões da conta são revalidadas a cada requisição; a troca de gestão continua revogando tokens.

Escopos `write`/`delete` habilitam as rotas operacionais, sem confirmação humana por alteração. Criar quadros exige mesa e alcance all; diretorias continuam limitadas às suas permissões. A API cobre quadros, itens, comentários, documentos, automações, modelos/recorrência, formulários, anexos privados e Financeiro (somente mesa). Itens vão à lixeira e quadros são arquivados. Exclusão de outros registros operacionais tem auditoria; lançamentos financeiros mantêm tombstone e saem de listas/somas. Histórico é somente leitura; gestão de contas, credenciais e aprovação de propostas continuam exigindo sessão humana. OpenAPI ampliado para versão 1.1.0 com `/connector/permissions`, preservando as operações antigas.

Arquivos desta alteração: `shared/connector.ts`, `worker/credentials.ts`, `worker/connector-operations.ts`, `worker/openapi-direct.ts`, `worker/{auth,index,operations,db,finance,openapi}.ts`, `src/Settings.tsx`, `tests/connector-access.test.ts`, `e2e/muse-access.spec.ts`, `rules-tests/access.test.ts` e documentação. Alterações anteriores do workspace preservadas.

Verificação local: 110 unitários, 13 regras Firestore, 38 e2e, 36 acessibilidade e 12 PWA aprovados; 3 PWA ignorados conforme perfil. Build e empacotamento dry-run aprovados. Nenhum deploy ou criação de credencial real. Atualizar/importar o OpenAPI e gerar uma nova credencial no ambiente publicado são passos pendentes para validação real no Muse.


## Publicação registrada

Commit: `4b57bcea5f1a1cd17efb63134129c0d9237f688678d05be578bdf91a9cd4ed8d` · publicação: 2026-12-22T16:30:33Z (UTC). Deploy concluído; validação funcional com contas reais continua pendente.

## Melhorias completas — Fase 1, 22/12/2026 (implementação local)

Implementados os seis itens da Fase 1: painel configurável por conta, receitas de até três etapas, prévia de reprogramação de dependências, coluna de localização, convidado somente leitura e leitura offline. Detalhes, limites e pendências em [PLANO-FASES-2026-12-22.md](PLANO-FASES-2026-12-22.md). Nenhuma alteração de escopos, endpoints operacionais ou confirmação de propostas Muse; localização aparece nos metadados/valores autorizados. Financeiro continua exclusivo da mesa e não admite link externo. Sem migração ou escrita de dados de negócio em produção.

Verificação local: 140 testes unitários e 14 regras Firestore em emulador aprovados; 36 acessibilidade aprovados; 15 PWA aprovados e 3 ignorados conforme perfil. A suíte de 50 e2e teve 49 aprovações e um bloqueio visual no botão Sair em celular; após corrigir o aviso duplicado, os dois cenários offline desktop/celular foram repetidos e aprovados. A CI repetirá a suíte completa no commit publicado. Build/TypeScript e dry-run aprovados antes da publicação; resultados finais do pipeline serão registrados separadamente. As falhas iniciais de seletores, ordem dos registros, contraste e avisos sobrepostos foram corrigidas, sem esconder as falhas originais.

Publicação desta fase ainda pendente neste registro local. Validação com sessões reais de mesa/diretorias, dados da Copa, um novo link externo institucional, extrato/Pix real, aprovação Muse e Safari físico não executada. Fases 2–4 ainda pendentes; não declarar o prompt integralmente concluído.

## Fase 1 publicada — 22/12/2026, 18h07 (São Paulo)

Commit `89d9084b44bc835ad802979beb25eefd233edce01b7f906ddd708deb4bbe318e` publicado pelo [pipeline 51169398522](https://github.com/contatoaaaclp-design/gestao/actions/runs/51169398522), Worker `2813f5a8-3bd8-440d-b254-85bb78deaccb`. A CI aprovou 140 unitários, 14 regras, todos os 50 e2e, 36 acessibilidade e 15 PWA (3 ignorados por perfil), build e empacotamento. O painel está na Visão geral da sessão Marine e da demonstração. A execução anterior foi cancelada antes do deploy para incluir essa integração. Registro automático no PR #21.

Smoke público às 18h09 confirmou frontend/API no mesmo commit, status/OpenAPI/manifesto/service worker/leitor offline 200, exclusão dos links externos do cache e 401 nas novas rotas sem autenticação. Evidência local: artifacts/phase-one-smoke-20261222.json. Não houve teste autenticado ou nova leitura de dados de negócio em produção; cota e contas reais continuam pendentes.

## Melhorias — Fase 2, 22/12/2026 (implementação local)

Ata com extração estrutural de texto colado/descrição, revisão da mesa, confirmação de Agenda e criação atômica/idempotente somente na diretoria dona. Resumo semanal sob demanda, histórico paginado por período, grupos sem movimentação, marcações de prazo/status ausentes, Markdown e fechamento revisado na sexta após 17h30, primeiro em 08/01/2027. Desenho e limites em PLANO-FASES-2026-12-22.md; leituras em QUOTAS.md. Sem IA paga, novo cron, migração, backfill ou mudança de contrato Muse.

146 unitários, 14 regras no emulador isolado 18090 (inclui consulta REST real com intervalo e cursor), quatro e2e novos desktop/celular com axe, TypeScript/build e dry-run aprovados localmente. A porta 18089 estava ocupada; não foi encerrado o processo que a utilizava. Revisões e fechamentos continuam server-only. A CI fará a repetição integral antes da publicação. Anexos PDF/DOCX não são convertidos automaticamente: o desenho escolhido usa colagem explícita de seu texto. Nada foi gerado em produção ou enviado a pessoas. Fases 3 e 4 continuam pendentes; não declarar o prompt inteiro concluído.

## Fase 2 publicada — 22/12/2026, 18h34 (São Paulo)

Commit `2ed9422897569024a190b2b53e7df8f6e3315f194a50ea33a223c0d53c4dd253`, [pipeline 51172502522, segunda tentativa](https://github.com/contatoaaaclp-design/gestao/actions/runs/51172502522), Worker `12229608-8638-4842-8d5b-ef53fc59453a`. A primeira tentativa aprovou os testes mas não localizou o artefato recém-enviado; ele foi confirmado pela API do GitHub. A segunda repetiu os checks, baixou/comparou o artefato e publicou sem fallback manual. CI: 146 unitários, 14 regras, 54 e2e, 36 acessibilidade, 15 PWA aprovados e 3 ignorados, build/dry-run aprovados.

Smoke público às 18h39: frontend e API identificam o commit correto; status/OpenAPI/PWA 200 e novas rotas de fechamento/histórico/ata sem credencial 401. Evidência local em artifacts/phase-two-smoke-20261222.json. Nenhum dado de negócio foi consultado ou alterado para esse smoke; testes autenticados e o primeiro fechamento real continuam pendentes.

## Melhorias — Fase 3, 22/12/2026 (implementação local)

Modo evento com fichas, QR local/câmera, conferência por evento e revogação; Produtos com preço/estoque/Pix configuráveis, revisão de pedido e baixa somente após pagamento confirmado por pessoa; Financeiro com previsto/realizado por evento, CSV Cora revisado/deduplicado, conciliação e vínculo a item. Sem preços, tecido, datas ou responsáveis presumidos. Índices pesquisáveis são somente leitura e não viram demandas ou atalhos para alterar estoque. JSON/backup e exportações CSV próprias incluídos. Limites em PLANO-FASES-2026-12-22.md e QUOTAS.md.

157 unitários (29 arquivos), 14 regras em emulador 18091 incluindo batchGet REST real e negação dos caminhos novos, e seis e2e desktop/celular com axe aprovados localmente. QR produzido pelo navegador foi efetivamente decodificado; os testes de negócios exercitam handlers reais com banco simulado. Build/TypeScript e dry-run aprovados após corrigir um literal de tipo do cache financeiro; a CI repetirá tudo no commit publicado. Não houve operação de negócio, nova credencial ou consulta autenticada em produção. Fase 4 segue pendente.

## Fase 3 publicada — 22/12/2026, 22h57 (São Paulo)

Commit `709fe889ae4875a99a12d1bf2178f7f1b60fd596abfd4ac97aa9bb4bb1d08638`, [pipeline 51222818668](https://github.com/contatoaaaclp-design/gestao/actions/runs/51222818668), Worker `37347d01-731a-4a59-8e1b-f98eb5786db5`, publicado em 2026-12-23T01:57:34Z. CI: 157 unitários, 14 regras, 60 e2e, 36 acessibilidade e 15 PWA (3 ignorados), build/dry-run e comparação do artefato aprovados. O run 51223031993 é um check do Dependabot; a evidência de publicação é o pipeline Verificações acima.

Smoke público às 23h08 confirmou frontend/API no commit esperado, rotas públicas/PWA 200 e novas rotas privadas de evento, Produtos e banco 401 sem credencial. Evidência local: artifacts/phase-three-smoke-20261222.json. Sem leitura autenticada de negócio ou validação com contas reais.

## Fase 4 — implementação e verificação local, 22/12/2026

Patrimônio com QR autenticado, empréstimos/devoluções e histórico; ofícios com contador anual global, conferência legada, cancelamento sem reuso, protocolo/lembrete e PDF local no timbre da Atlética; retrospectiva com busca protegida, arquivos vinculados e encerramento revisado integrado ao arquivo/passagem existente. Detalhes e limites em PLANO-FASES-2026-12-22.md; estimativas em QUOTAS.md. Sem serviço/plano/chave paga, mudança de contrato Muse ou dados reais inventados.

165 unitários em 30 arquivos, 14 regras em emulador 18091 e seis e2e novos desktop/celular com axe aprovados. E2e inicialmente detectou seletor sem rótulo explícito: corrigido e seis casos repetidos com sucesso. TypeScript/build inicialmente detectou tipagem unknown nos testes de Response.json: corrigida; build e dry-run repetidos e aprovados. PDF baixado pelo navegador (duas páginas) teve texto extraído, ambas páginas renderizadas e inspecionadas: timbre, número, acentos, margens, assinatura a definir e rodapé legíveis. Evidências locais: artifacts/phase-four-*.log, artifacts/oficio-generated-{1,2}.png e PDF em test-results. A CI integral e publicação desta fase serão registradas após conclusão; não há alegação de testes institucionais reais.

Pendências reais: mesa conferir próximo número livre de cada ano, modelo/texto/assinatura de ofício, protocolo/prazo/destinatário do lembrete; inventário e QR físico com contas permitidas/negadas; conferência de fornecedores/preços/anexos/encerramento pela mesa; câmera/PWA em aparelhos físicos, permissões entre diretorias, Cora/Pix e Muse autenticado. Não foi enviado ofício, fechado evento, movimentado patrimônio ou emitido número institucional real durante os testes.

Contadores restaurados de backup ficam bloqueados para emissão até nova conferência pela mesa; não se presume que uma cópia antiga contenha o último número usado. Fichas de patrimônio têm teto adicional de 750 KB validado antes da escrita.

## Quatro fases publicadas — 22/12/2026, 23h18 (São Paulo)

Fase 4 publicada pelo [pipeline 51225928415](https://github.com/contatoaaaclp-design/gestao/actions/runs/51225928415), commit `ee7db880c687ba6eda3812f9f93ce6bfb530167ff9e328ac3db25d888589c7a6`, Worker `02bf604c-78ad-4dea-948b-d1afc8c2e5b6`, publicação 2026-12-23T02:18:23Z. Inclui a proteção de contadores após restauração. O pipeline anterior 51225623593 foi cancelado ainda nos e2e, antes do deploy, para publicar o ajuste final. Registro automático de publicação no PR #24, sem necessidade de mesclá-lo para o site estar publicado.

CI final: 165 unitários, 14 regras, 66 e2e desktop/celular, 36 acessibilidade, 15 PWA aprovados e 3 ignorados conforme perfil; TypeScript/build, dry-run, upload/download/comparação do artefato e deploy aprovados. Smoke às 23h19 confirmou frontend/API no mesmo commit, status/OpenAPI/PWA e os dois logos 200, rotas novas de contador, materiais, ofícios e retrospectiva 401 sem credencial. Evidências locais: artifacts/phase-four-ci.log e artifacts/phase-four-smoke-20261222.json. Nenhuma consulta autenticada de negócio para esse smoke.

Os 14 itens das quatro fases estão implementados e publicados em https://farol.aaaclp.com. Isso não equivale a homologação com contas reais: conferências da mesa/diretorias, dados/documentos institucionais, dispositivos físicos, Cora/Pix e Muse continuam pendentes conforme VALIDACAO.md. Não foi contratado serviço/plano/API paga, nem executada migração ou operação institucional fictícia.
## Bastidor do conector Muse — implementação local, 22/12/2026

Implementados: `GET /api/v1/connector/overview` com resumo privado por quadro, contagens de status/prazo/inatividade/propostas e autorização atual; renomear grupo por proposta com antes/depois ou por `PATCH /connector/boards/{boardId}/groups/rename` direto com histórico; quarta autorização **Escrita direta sem exclusão**, escopos read/write, combinável com quadros selecionados e um ano. OpenAPI 1.2.0 preserva IDs/rotas anteriores. Credenciais existentes não foram migradas. Exclusão de grupos continua indisponível; edição genérica do quadro não contorna esse bloqueio, nem a remoção de colunas sem delete. Resumos, itens e propostas são atualizados no mesmo commit com precondições de versão, também nos fluxos de formulário, automação, restauração e aprovação/expiração.

Dados antigos exigem preparação paginada pela mesa em Configurações → Conector Muse, somente após a cota liberar; até lá, ready:false sem números parciais. Cada clique avança uma página por quadro. Não houve backfill, leitura autenticada de negócio, credencial nova ou alteração de dados institucionais em produção nesta execução. Não foram criados painel de cota, polling ou serviço pago. Custo, critérios de contagem e limites estão em QUOTAS.md; roteiro executável com contas/aparelhos reais, incluindo as sete propostas importadas, está em VALIDACAO.md.

Verificação local: 176 unitários em 31 arquivos aprovados. Regras Firestore: 14/14 no emulador isolado 18092, incluindo batchGet, contadores do resumo, mudança de estado de proposta e consulta filtrada reais. Seis e2e desktop/celular do conector com axe aprovados após corrigir contraste dos campos da proposta e nome acessível do botão com contador. Build/TypeScript e dry-run do Worker aprovados. Uma tentativa anterior de regras reutilizou documentos órfãos de outra execução e falhou; repetição em base isolada passou. As primeiras tentativas e2e identificaram os problemas de acessibilidade descritos; eles foram corrigidos e os seis casos repetidos. Evidências locais em artifacts/connector-*.log.

Publicação pelo pipeline e suíte integral ainda pendentes neste registro; serão registradas após conclusão. Homologação com mesa/diretoria, instalação física/Push, anexo privado real, Muse autenticado e consumo de cota observado continuam pendentes. Preparação dos resumos não foi acionada automaticamente.

## Bastidor do conector publicado — 22/12/2026, 23h41 (São Paulo)

Commit `9a7fca9f576d2ad18ef25c602296425555cb4df097263c1d481eec1ed80d4b13`, [pipeline 51229730489](https://github.com/contatoaaaclp-design/gestao/actions/runs/51229730489), Worker `6a657761-3281-4d74-a2b3-76904700630b`. Versão pública informa publicação em 2026-12-23T02:41:25Z. Pipeline completo aprovado: 176 unitários, 14 regras Firestore, 70 e2e desktop/celular, 36 acessibilidade, 15 PWA aprovados e três ignorados conforme perfil; TypeScript/build, dry-run, comparação do artefato e deploy aprovados. Registro automático no PR #25, sem necessidade de mesclá-lo para os recursos estarem publicados.

Smoke público às 23h42: frontend e API no mesmo commit esperado, status/OpenAPI 1.2.0/manifesto/service worker 200, novas operações declaradas no contrato e 401 sem credencial na visão agregada, renomeação de grupo e preparação de resumo. Evidências: artifacts/connector-ci.log e artifacts/connector-smoke-20261222.json. Nenhuma leitura autenticada de negócio ou escrita institucional nesse smoke.

Implementado e publicado não significa validado com contas reais. Os resumos dos quadros antigos continuam aguardando preparação manual da mesa após a liberação da cota, e os sete passos institucionais permanecem pendentes em VALIDACAO.md. Nenhuma proposta real foi confirmada, grupo real renomeado ou credencial institucional criada nesta execução.

## Publicação registrada

Commit: `af08702b61b4c88223df2f1bf40857db0d6e42a467f28060f7b7ce372a0f6a9a` · publicação: 2026-12-23T03:20:22Z (UTC). Deploy concluído; validação funcional com contas reais continua pendente.

## Publicação registrada

Commit: `4b4f0ed3495c4b5a59d74789523630c20fcb6f9c0d53fd5cbe9976716b230afc` · publicação: 2026-12-23T04:16:47Z (UTC). Deploy concluído; validação funcional com contas reais continua pendente.

## Publicação registrada

Commit: `8e6186d783148cda045e82554581d27f519ae6d49945362a6378e9e43f6a3682` · publicação: 2026-12-23T11:21:57Z (UTC). Deploy concluído; validação funcional com contas reais continua pendente.

## Publicação registrada

Commit: `8576ec6b56d5979cc6e93e778061a37308fd5daa4796ae575a422b8a56f12e2f` · publicação: 2026-12-27T22:21:59Z (UTC). Deploy concluído; validação funcional com contas reais continua pendente.

## Publicação registrada

Commit: `7e1d996f929812d0bd042cddc6ce4f383851abfff34c990829753a142d6cc5e7` · publicação: 2026-12-27T23:54:50Z (UTC). Deploy concluído; validação funcional com contas reais continua pendente.

## Publicação registrada

Commit: `294924deedf2b472e5299c6e5074eada06d7dcf75f26dbb7055bc9478911f521` · publicação: 2026-12-28T04:16:27Z (UTC). Deploy concluído; validação funcional com contas reais continua pendente.

## Convite de notificações na primeira abertura — 28/12/2026

Implementado cartão no topo do espaço autenticado: **“Os avisos do Farol, perto de você”**, com a frase **“Receba avisos de propostas novas e prazos da sua diretoria neste aparelho.”** e botões **Ativar notificações** / **Agora não**. O pedido nativo depende do clique; não há solicitação automática de permissão. O convite só aparece com suporte, serviço configurado e permissão ainda não decidida, fora da demonstração.

Preferência por navegador/aparelho, independente da conta: no máximo uma impressão por sessão, intervalo mínimo de sete dias e teto de três impressões totais. “Agora não” fecha sem bloquear o app. Configurações mostra Push no topo, com **Ativo neste aparelho**, **Desativado** ou **Bloqueado pelo navegador**, incluindo orientação curta para desbloqueio. Ativo exige permissão concedida e correspondência entre a inscrição local e a registrada no servidor. O envio existente continua em **um aparelho por conta**; ativar em outro substitui o anterior. Não houve mudança de destinatários, textos, horários de envio ou autorização de propostas/Muse.

Validação local completa: **280 unitários/de servidor**, **15 regras/transporte REST no emulador**, **140 E2E** desktop/celular (20 novos), **38 acessibilidade** e **15 PWA** (3 exclusões preexistentes), além de TypeScript/Vite e dry-run aprovados. CI e publicação pelo pipeline normal ainda pendentes neste registro. Roteiro de homologação no celular e limites em [VALIDACAO.md](VALIDACAO.md). Nenhum serviço, pacote ou plano novo, envio de teste real ou alteração de dado institucional.

## Publicação registrada

Commit: `629639a403a81d014979e653b2791aafad4287a993632dbbea8924332e1398da` · publicação: 2026-12-28T12:02:09Z (UTC). Deploy concluído; validação funcional com contas reais continua pendente.

## Convite Push publicado — 28/12/2026, 09h02 (São Paulo)

O [PR #36](https://github.com/contatoaaaclp-design/gestao/pull/36) foi mesclado após CI verde. O [pipeline 52290005379](https://github.com/contatoaaaclp-design/gestao/actions/runs/52290005379) repetiu **280 unitários/servidor, 15 regras, 140 E2E, 38 acessibilidade e 15 PWA (3 exclusões preexistentes)**, build/dry-run e comparação do artefato, e publicou o commit acima. Worker `0e25dbda-dcca-4e94-ba40-60a9300357ef`. Não houve deploy manual.

Smoke público às 09h02: versões frontend/API iguais ao commit publicado; app, demo, manifesto, service worker e bundles 200; texto do convite, ações e três estados de Configurações presentes nos arquivos publicados; `/api/v1/push` protegido com 401 anônimo. Evidência local: `artifacts/push-smoke-20261228.json`. Não foi criada inscrição, enviada notificação ou consultado dado institucional autenticado. A ativação pelo diálogo nativo e o recebimento real no celular continuam com Vinícius, conforme roteiro em VALIDACAO.md. Este registro confirma a publicação que estava pendente na entrada de implementação acima.

## Investigação da entrega Push — 28/12/2026

Homologação real iniciada com Android/PWA fechado e Configurações em **Ativo neste aparelho**. A proposta de teste `dea3d6…eaf0f`, criada pelo conector às 09h18min31s para a mesa no quadro Atas, gerou o aviso correto e encontrou inscrição FCM registrada, mas não chegou na primeira rodada automática. Às 09h32 a fila ainda mostrava duas tentativas e estado pendente. Conta ativa, acesso e revisão da mesa foram confirmados em leitura limitada dos registros desse teste.

Sondagem direta com as chaves existentes recebeu 403 “invalid JWT provided”; sondagens posteriores receberam 201, inclusive uma repetição da biblioteca original. Vinícius confirmou recebimento com o app fechado após a sondagem aceita às 09h29min47s. Isso comprova a entrega direta e a exibição no Android, **não a correção do cron**. Não há evidência suficiente para trocar chaves ou atribuir a causa ao assinador.

O envio passa a registrar, no próprio aviso, data, status HTTP, resultado e etapa/classe de falha, sem conteúdo de exceção, JWT, chave ou endpoint. Trata-se de diagnóstico para localizar a divergência no Worker real, mantendo destinatários, texto, cron e três tentativas. **Causa raiz e homologação automática ainda pendentes**. Nenhuma alteração no convite, nas credenciais ou nas permissões. Verificação local inicial: 285 unitários/servidor e TypeScript aprovados; suíte completa será repetida na CI antes de publicar pelo fluxo normal.

## Causa identificada no envio automático Push — 28/12/2026

Diagnóstico publicado pelo [PR #42](https://github.com/contatoaaaclp-design/gestao/pull/42), pipeline [52297407191](https://github.com/contatoaaaclp-design/gestao/actions/runs/52297407191), com 285 unitários, 15 regras, 140 E2E, 38 acessibilidade e 15 PWA (3 exclusões preexistentes), build/dry-run e comparação do artefato aprovados. Smoke público de 19 itens aprovado. O primeiro teste foi recusado sem criar o item; recebimento por sondagem direta foi confirmado com o app fechado.

No segundo teste exclusivamente automático, proposta `3e64c1…9f3f13` criada às 09h51min25s, o Worker registrou **TypeError na requisição, sem status HTTP**. Reprodução no `workerd` mostrou que `redirect: "error"` exige a flag `fetch_redirect_error`, ausente na configuração publicada. A requisição era rejeitada antes de chegar ao FCM, mesmo com inscrição e destinatário corretos.

Correção mínima: usar **`redirect: "manual"`**, tratando redirecionamento como rejeição HTTP e sem seguir nem enviar autorização a outro destino. Sem alterar VAPID, assinador, convite, destinatários, mensagens ou cron. Duas regressões no runtime real falharam antes da correção e passaram depois: envio 201 para a mesa e recusa de redirecionamento 302 sem segundo host. **287 unitários/servidor em 40 arquivos** aprovados localmente. CI/publicação da correção e teste automático final no Android ainda pendentes neste registro.

## Estado de Push após remoção da inscrição — 28/12/2026

Além da correção de transporte do [PR #44](https://github.com/contatoaaaclp-design/gestao/pull/44), revalida-se a inscrição ao abrir Configurações e ao retornar ao app. Durante a consulta, a tela informa Verificando, sem manter um Ativo antigo. Inscrição removida do servidor passa a Desativado; ao clicar para reativar, uma inscrição local sem registro correspondente é renovada em vez de restaurar um endpoint possivelmente vencido. Sem polling ou solicitação automática de permissão; convite, intervalo e teto preservados.

24 cenários de Push desktop/celular aprovados localmente, incluindo retorno a Configurações, retorno de foco e renovação após remoção no servidor sem repetir permissão já concedida. Esses quatro casos novos ampliam a suíte integral para 144 E2E. Não há mudança de chave VAPID, credencial ou suporte a múltiplos aparelhos; permanece um aparelho por conta. Publicação desta revalidação e teste final automático ainda pendentes neste registro.

## Publicação registrada

Commit: `2e9effdeb6ee74587f5b5d18d9c1c06262a0e73ad4125a9f6c556083d65c0bee` · publicação: 2026-12-28T13:23:56Z (UTC). Deploy concluído; validação funcional com contas reais continua pendente.

## Entrega automática de Push homologada no Android — 28/12/2026

**Vinícius confirmou recebimento real com o Farol fechado**, sem sondagem direta, no teste final criado pelo conector para revisão da mesa. Proposta `f6f547…fc4c05` criada às **13h54min34s**; o cron enviou às **13h54min43s**, na primeira tentativa, com **FCM 201**, resultado accepted, estado done e fila pendente vazia. Mesma inscrição do Android usada desde o início do diagnóstico. As três propostas de teste foram conferidas na API como rejected, sem confirmar a criação dos itens.

Causa corrigida pelo [PR #44](https://github.com/contatoaaaclp-design/gestao/pull/44): `redirect: "error"` era inválido no Workers sem a flag correspondente e lançava TypeError antes do HTTP. `manual` envia normalmente e continua sem seguir redirecionamentos. O [PR #45](https://github.com/contatoaaaclp-design/gestao/pull/45) corrige a indicação antiga de Ativo após remoção no servidor e permite renovar a inscrição pelo clique de ativação. O convite não foi refeito; nenhum destinatário, horário, mensagem, chave ou permissão foi alterado.

Publicações pelo pipeline normal: diagnóstico #42 às **09h49min02s**, correção do transporte #44 às **10h11min51s**, revalidação de estado #45 às **10h23min56s**. Último commit publicado: `2e9effd`, Worker `19a23d2f-2cd4-4803-9786-626bac53df7f`, [pipeline 52303173583](https://github.com/contatoaaaclp-design/gestao/actions/runs/52303173583). Suíte final: **287 unitários/servidor (40 arquivos), 15 regras, 144 E2E, 38 acessibilidade e 15 PWA (3 exclusões preexistentes)**, build/dry-run e comparação do artefato aprovados. Smoke público 19/19 aprovado. Sem deploy manual, serviço/dependência nova ou mudança de credencial. Essa homologação comprova o caso Android/mesa testado, não todos os aparelhos ou entrega garantida em qualquer condição de rede.

## Símbolo próprio na barra de notificações — 28/12/2026

A pedido do usuário, o ícone colorido do aviso e os ícones do PWA são preservados. Somente a barra recebe um farol simplificado branco com transparência, fornecido por `badge` em `showNotification`. Fonte vetorial `notification-badge.svg`, exportação PNG 96×96 e script reproduzível separados das artes coloridas existentes. A apresentação final e a cor são decididas pelo Android/navegador.

O PNG entra no cache público e no hash de versão do service worker. É necessário atualizar o app/service worker; a personalização vale para notificações novas. Build TypeScript/Vite, dry-run e 15 PWA (3 exclusões preexistentes por perfil) aprovados localmente, incluindo disponibilidade, dimensões e presença do badge no cache. Arte conferida em 96, 24 e 16 pixels e validada com pixels brancos e fundo transparente. Publicação pela CI e aparência final no Android ainda pendentes neste registro. Nenhuma mudança no envio, mensagem, assinatura, permissão ou ícone colorido.

O [PR #48](https://github.com/contatoaaaclp-design/gestao/pull/48) foi mesclado e o [pipeline 52346885832](https://github.com/contatoaaaclp-design/gestao/actions/runs/52346885832) aprovou as suítes e publicou o commit `95c934e`. Smoke público aprovado às 14h30: badge PNG 96×96 correto, ícone colorido 192×192 idêntico ao arquivo anterior e service worker com badge novo/ícone antigo. Nenhuma notificação real de teste foi enviada. A aparência física na barra depende do Android/navegador após atualizar o PWA.

O pipeline falhou somente depois da publicação, ao propor o registro: o STATUS inteiro ultrapassou o limite de 65.536 caracteres da descrição de PR do GitHub. O workflow passa a usar resumo curto com commit, link do pipeline e referência ao documento, mantendo o registro completo versionado e todas as verificações/condições de deploy. Reexecução desse fluxo com a correção ainda pendente neste registro.

Na CI dessa correção, o GitHub também retornou duas vezes “None of the provided artifact IDs were found” imediatamente após upload, embora a API confirmasse os IDs existentes. Adicionada uma única repetição do download após cinco segundos em check/deploy, sempre pelo mesmo ID, com o mesmo download verificado. A última tentativa e a comparação continuam obrigatórias; não há fallback para outro artefato nem flexibilização dos testes. Nenhum timeout de teste foi alterado.

## Publicação registrada

Commit: `6e66feae134ffd58bad6f0c896ee5a4cf9c2bf4d6d26c16982d3c920a36b6ae2` · publicação: 2026-12-28T17:54:55Z (UTC). Deploy concluído; validação funcional com contas reais continua pendente.

## Badge publicado e registro automático concluído — 28/12/2026

O [PR #48](https://github.com/contatoaaaclp-design/gestao/pull/48) fornece o farol monocromático para a barra, preservando os arquivos coloridos. O [PR #49](https://github.com/contatoaaaclp-design/gestao/pull/49) corrigiu a descrição longa do registro e a repetição limitada do download. Publicação final às **14h54min55s de São Paulo**, [pipeline 52351253135](https://github.com/contatoaaaclp-design/gestao/actions/runs/52351253135), Worker `ac6a0bdd-cc00-4f53-b1e7-8daaa8dd4cf3`, com check/deploy verdes e PR de registro criado com 264 caracteres. Suíte: 287 unitários, 15 regras, 144 E2E, 38 acessibilidade e 15 PWA (3 exclusões preexistentes), build/dry-run e comparação do artefato aprovados.

Smoke às 14h55: frontend/API no commit publicado, novo PNG 96×96 correto, ícone colorido 192×192 igual ao arquivo preservado e service worker fornecendo badge novo com icon anterior. Evidência `artifacts/badge-workflow-smoke-20261228.json`. Nenhum Push ou proposta de teste foi criado para esta mudança visual. Atualizar o aplicativo/service worker e conferir numa notificação nova; avisos já exibidos não são redesenhados, e a aparência final é controlada pelo Android/navegador.

## Publicação registrada

Commit: `964fcdd517e3fc9055141c49df06bfb32d268f4b9383e6590f9e11ec613a7f7f` · publicação: 2026-12-28T23:59:06Z (UTC). Deploy concluído; validação funcional com contas reais continua pendente.

## Publicação registrada

Commit: `e3679679644b33e08e4b426cbdd8b2c6cf51c636d1d31f641552eee01befcbe2` · publicação: 2026-12-29T01:07:45Z (UTC). Deploy concluído; validação funcional com contas reais continua pendente.
