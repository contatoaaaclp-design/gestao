# Acessibilidade

Revisado em 28/12/2026 contra `a11y-tests/screens.spec.ts` e o pipeline publicado. `npm run test:a11y` executa axe com Playwright em desktop/celular, com regras WCAG 2 A/AA e 2.1 A/AA; violações `critical` ou `serious` bloqueiam a CI.

São **19 telas, 38 combinações de tela/perfil**: pública, privacidade, quadro, visão geral, meu trabalho, calendário consolidado, caixa de entrada, Configurações, conector Muse, dados/arquivos, módulos, Sobre, Financeiro, Kanban, Gantt, painel, carga de trabalho, documentos e detalhes. Os cenários usam demonstração/dados locais; formulários autenticados como passagem, Push e registro financeiro exigem conferência manual. A suíte E2E também cobre foco/recuperação e contraste de avisos durante animação.

Relatórios completos vão para `accessibility-test-results/…/axe-result.json`; a CI guarda o artefato `accessibility-results` por sete dias, inclusive em falha, com achados não críticos. Não há exclusão de elementos nem desativação de regras de varredura. O deploy depende do check aprovado. [Comandos de desenvolvimento](DESENVOLVIMENTO.md).

A aprovação automatizada não comprova conformidade integral ou uso com leitor de tela: conferir teclado, foco visível/restaurado, zoom, leitor de tela, contraste e formulários autenticados com titulares. O perfil celular usa Chromium; não comprova Safari/iPhone físico. Resultados e conferências ficam na fonte única [VALIDACAO](VALIDACAO.md), incluindo interface atual da API 1.4.0, diagnóstico Google e Push em vários aparelhos.
