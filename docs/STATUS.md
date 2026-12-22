# Inventário e critérios de entrega

A configuração de produção atual da AAACLP está em [Gestão Marine 2027](MARINE-2027.md), com permissões de diretoria/mesa, os 73 itens importados e os critérios de conferência. O inventário genérico abaixo descreve a base preservada, incluindo módulos disponíveis na demonstração.

Código implementado não significa integração de produção validada. O projeto inicial é uma implementação própria; nenhuma parte do código privado ou da identidade do monday foi obtida.

| Área             | Implementado                                                                                                                                                        | Limite / validação necessária                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Página pública   | Apresentação, quatro produtos e entrada                                                                                                                             | Identidade provisória Gestão                                                                                              |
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
| Google           | OAuth, leitura Gmail, envio confirmado, Agenda e entrada incremental de tickets                                                                                     | Depende de credenciais/consentimento; não testado com a conta da empresa                                                  |
| GitHub           | OAuth, issues/PRs, fila de escrita, polling paginado e webhook assinado                                                                                             | Uma associação por repositório; validação real ainda necessária                                                           |
| Muse | Contrato OpenAPI preservado, tokens individuais, escopos/quadros e propostas com confirmação e expiração | Conexão preexistente informada pelo usuário; conferir fluxos novos com contas reais |
| Migração         | Inventário, mapeamento, itens, um nível de subitens, comentários e anexos, checkpoint e relatório                                                                   | Workdocs, automações e permissões complexas exigem trabalho manual; token/origem ainda não disponíveis                    |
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

Não estão implementados: construtor geral de workflows com múltiplos passos, editor rico de documentos, construtor visual de formulários, automação de vendas baseada em e-mail, auditoria corporativa imutável, SAML/SCIM, aplicativo móvel nativo e recursos de IA dentro do Gestão. A integração escolhida de IA é com o aplicativo Muse externo.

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

## Publicação registrada

Commit: `3ac084a4b50b7645af0d3ee3e98a164b2b3c4f14e95e835a2f95a8117d92844b` · publicação: 2026-12-22T15:12:00Z (UTC). Deploy concluído; validação funcional com contas reais continua pendente.
