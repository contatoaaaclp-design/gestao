# Registros e evidências até 28/12/2026

Arquivo morto. Fontes completas, imutáveis, anteriores à consolidação:

- [STATUS em e367967](https://github.com/contatoaaaclp-design/gestao/blob/e367967/docs/STATUS.md).
- [VALIDACAO em e367967](https://github.com/contatoaaaclp-design/gestao/blob/e367967/docs/VALIDACAO.md).
- [QUOTAS em e367967](https://github.com/contatoaaaclp-design/gestao/blob/e367967/docs/QUOTAS.md), incluindo estimativas detalhadas por operação das quatro fases.

Essas versões continuam no histórico Git, com datas, causas, correções, quantidades e nomes de evidências locais. Logs de `artifacts/` são ignorados e podem não acompanhar outro checkout; não devem ser tratados como prova pública disponível. O resumo atual por funcionalidade está em [VALIDACAO](../VALIDACAO.md).

## Publicações que sustentam o estado atual

| Data São Paulo | Commit / execução | Evidência preservada |
| --- | --- | --- |
| 20/12/2026 | Importação Marine | 73 itens verificados; segunda passagem criou zero, seis quadros de origem; contagens históricas em MARINE-2027 |
| 21/12 | Infraestrutura/anexos | Firebase/Cloudflare configurados; Storage privado com upload/download assinado e teste removido; não comprova todo fluxo de formulário |
| 22/12, 23h18 | `ee7db88`, [51225928415](https://github.com/contatoaaaclp-design/gestao/actions/runs/51225928415) | Quatro fases publicadas, contadores restaurados bloqueados até conferência; testes não são homologação institucional |
| 22/12, 23h41 | `9a7fca9`, [51229730489](https://github.com/contatoaaaclp-design/gestao/actions/runs/51229730489) | Resumos materializados, renomeação de grupo e escrita direta sem exclusão; preparação explícita, sem backfill |
| 23/12 | E-mail | Mesa relatou Resend Free, domínio verificado e recebimento real do teste; demais categorias/aparência não presumidas |
| 28/12, 10h23 | `2e9effd`, [PR #44](https://github.com/contatoaaaclp-design/gestao/pull/44) | Correção do transporte Push no runtime Workers; revalidação de inscrição ao retornar ao app |
| 28/12, 13h54 | Push Android automático | Primeira tentativa FCM 201 e recebimento com app fechado, sem sondagem direta; propostas de teste recusadas sem criar itens |
| 28/12, 14h54 | `6e66fea`, [52351253135](https://github.com/contatoaaaclp-design/gestao/actions/runs/52351253135) | Badge e pipeline estável; aparência física ainda sem homologação. Descrição curta de registro e retentativa limitada de download |
| 28/12, 20h59 | `964fcdd`, [52411723750](https://github.com/contatoaaaclp-design/gestao/actions/runs/52411723750) | API 1.4.0, 29 requisições autenticadas, Agenda/PDF da mesa e consultas Muse confirmadas; ensaios descartáveis removidos preservando auditoria |
| 28/12, 22h07 | `e367967`, [52421701046](https://github.com/contatoaaaclp-design/gestao/actions/runs/52421701046) | PR #54 publicado, suíte completa e frontend/API no mesmo SHA reconferidos nesta revisão |

## Causas e decisões preservadas

Push: `redirect:"error"` exigia flag ausente no runtime e gerava TypeError antes de chegar ao FCM. A correção usa `redirect:"manual"` e rejeita redirecionamento, sem trocar VAPID. Um aceite de sondagem direta não comprovava cron; o teste automático posterior às 13h54 comprovou o fluxo no Android observado. O modelo antigo de um aparelho foi superado por até cinco inscrições na entrega da API 1.4.

Pipeline: uma descrição contendo todo STATUS ultrapassou o limite de corpo do GitHub depois que o deploy já havia ocorrido. A descrição atual é curta. Falha intermitente ao baixar artefato recém-enviado levou a uma única retentativa de cinco segundos; o segundo download permanece obrigatório, mesmo ID e digest, com comparação antes de publicar. Não há reconstrução/fallback de artefato ou teste opcional.

Dependências: Vite/plugin React são atualizados juntos e agrupados no Dependabot; transporte de artefato também agrupado. O PR #54 consolidou TypeScript 7.1.2, tipos Node 26.6.12, Workers 5.20261223.1, plugin React 6.4.0, Vite 8.4.6, Lucide 1.96.0 e Wrangler 4.177.0. A CI usa Node 24; tipos Node 26 não autorizam APIs desse runtime. `strict` e `skipLibCheck:true` preexistentes foram preservados; há colisões ambientais DOM/Worker/Node fora da configuração normal, não uma prova de ausência de conflito global. Diagnósticos locais em `artifacts/deps-20261228/` e diário original. Suite do release: 302 unitários, 15 regras, 154 E2E, 38 axe, 15 PWA, três exclusões preexistentes.

Agenda: descrições antigas priorizavam responsável sobre diretoria. A implementação atual prioriza atribuição à mesa, depois diretoria explícita e então responsável nos compartilhados; Atas/Financeiro ficam na mesa. Drive continua seguindo dono do quadro. Transferência só move após decisão do destino ou mesa. [Regra viva](../GOOGLE.md).

Formulários, navegação/histórico/rascunhos e produtividade já estão implementados/publicados: relatos “local, sem publicação” eram da data de cada entrega. A [API e produtividade original](https://github.com/contatoaaaclp-design/gestao/blob/e367967/docs/MELHORIAS-API-PRODUTIVIDADE-2026-12-28.md) preserva as primeiras leituras das seis conexões e o ensaio real. Estados registrados no banco não verificam o Google ao vivo. A credencial temporária de homologação foi mantida por decisão do usuário, sem ampliar escopo/validade.

A antiga revisão [DEPENDABOT-2026-12-22](https://github.com/contatoaaaclp-design/gestao/blob/e367967/docs/DEPENDABOT-2026-12-22.md) também registrava uma desconexão externa Vercel ainda pendente naquele momento. Nenhum arquivo de configuração Vercel está versionado; esta revisão não conferiu nem alterou o painel externo. Se continuarem previews, a administração verifica a conexão Git no provedor, sem presumir que apagar documentação desligue um serviço.

## Pedidos futuros, sem promessa de implementação

O [registro das diretorias](MELHORIAS-DIRETORIAS-2026-12-26.md) preserva fases 3–5 parcialmente antecipadas ou não executadas: unificação de painéis/contagens, rotação guiada/auditoria integral, encaminhamentos como propostas por diretoria, pauta/cobrança, aprovação geral de gastos, contribuições entre áreas, relatório semanal automático, limpeza controlada dos importados, sandbox e fluxos específicos das diretorias. Esses pedidos não podem ser descritos como entregues pela existência de telas relacionadas. Reavaliar contra código e decisão institucional antes de planejar outra entrega.
