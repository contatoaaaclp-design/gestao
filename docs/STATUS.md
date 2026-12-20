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
| Muse             | OpenAPI, tokens individuais, escopos/quadros, propostas e confirmação no Gestão                                                                                     | Custom Connector precisa ser cadastrado e testado na conta do usuário                                                     |
| Migração         | Inventário, mapeamento, itens, um nível de subitens, comentários e anexos, checkpoint e relatório                                                                   | Workdocs, automações e permissões complexas exigem trabalho manual; token/origem ainda não disponíveis                    |
| Backup           | Exportação paginada e restauração em destino vazio                                                                                                                  | Arquivos binários e Firebase Auth precisam de cópia própria                                                               |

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
