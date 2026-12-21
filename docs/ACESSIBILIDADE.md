# Acessibilidade automatizada

`npm run test:a11y` executa axe com Playwright, seguindo a [integração documentada pelo Playwright](https://playwright.dev/docs/accessibility-testing), nos perfis desktop e celular. Verifica WCAG 2 A/AA e 2.1 A/AA, bloqueando a CI quando há violações de impacto `critical`, conforme o escopo solicitado.

São 12 telas: página pública, quadro, visão geral, meu trabalho, calendário consolidado, caixa de entrada, equipe/Configurações, conector Muse, dados/arquivos, módulos, Sobre e Financeiro. Os cenários usam dados locais de demonstração para não depender de contas reais. Os formulários que exigem sessão Firebase (passagem de gestão, ativação Push e registro financeiro) ainda exigem conferência manual autenticada; as permissões de servidor possuem testes próprios.

Relatórios completos são escritos em `accessibility-test-results/…/axe-result.json` e anexados à execução. A CI guarda `accessibility-results` por sete dias mesmo quando a suíte falha, incluindo achados não críticos para acompanhamento. O job de deploy depende da aprovação dessa verificação. Não há exclusão de elementos nem desativação de regras de varredura.

A primeira rodada encontrou botões sem nome no celular: busca e recolher/expandir navegação. O texto era ocultado pelo layout responsivo; ambos agora têm aria-label permanente. A auditoria automática não comprova conformidade integral: conferir teclado, foco, zoom, leitor de tela, contraste e formulários autenticados com mesa/diretorias reais. Achados de outros impactos permanecem no relatório, sem declaração de acessibilidade integral ou validação em produção.
