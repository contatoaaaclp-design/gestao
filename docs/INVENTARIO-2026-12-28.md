# Inventário documental — 28/12/2026

Base: `e367967`, mesma versão conferida no frontend/API públicos e no pipeline [52421701046](https://github.com/contatoaaaclp-design/gestao/actions/runs/52421701046). Antes: **19 Markdown e uma imagem** em `docs/`, mais README raiz. Classificação: **(a)** manual/referência viva; **(b)** histórico útil; **(c)** obsoleto/duplicado.

## Classificação e destino de todos os arquivos originais

| Arquivo original | Classe | Destino / motivo |
| --- | --- | --- |
| `README.md` da raiz | a | Enxugado para entrada do projeto, execução e índice; procedimentos têm referência própria |
| `docs/GUIA-DO-GESTAO.md` | a | Manual oficial consolidado; retiradas instruções Gmail, convite datado, contagens antigas como atuais e pendências já resolvidas |
| `docs/MARINE-2027.md` | a | Referência institucional/estrutura/importação; contagem de 73 identificada como histórica, sem repetir o manual |
| `docs/GOOGLE.md` | a | Fonte de OAuth/Agenda/Drive/diagnóstico; corrigidas precedência da diretoria, horários, PDF e situação publicada |
| `docs/NOTIFICACOES.md` | a | Sete dias, lembretes atuais, sinais da caixa e até cinco aparelhos Push |
| `docs/EMAIL.md` | a | Configuração/fila Resend preservadas, evidências centralizadas e tetos identificados como configuração do projeto |
| `docs/TROCA-DE-GESTAO.md` | a | Mantido checklist, atualizado para credenciais/perfis atuais e revisão de contas/aparelhos |
| `docs/BACKUP-E-RESTAURACAO.md` | a | Conteúdo atual, duração recalculada pelas coleções/páginas atuais, visualizações/recorrências, limites de Auth/binários/credenciais e conferência de vínculos/contadores restaurados |
| `docs/QUOTAS.md` | a | Custos/limites atuais, busca/contexto/lotes, diagnóstico e Push; estimativas antigas detalhadas acessíveis no Git |
| `docs/ACESSIBILIDADE.md` | a | Corrigido para 19 telas/38 cenários, privacidade incluída; mantidos limites da auditoria |
| `docs/DEPLOY.md` | a | Pipeline atual, npm ci, ID de artefato, retentativa obrigatória e descrição curta de registro; sem mudar workflow |
| `docs/DESENVOLVIMENTO.md` | a | Comandos atuais, fontes da API 1.4, fases incluindo e-mail, importadores e Dependabot como referência única |
| `docs/CONFIGURAR-CLOUDFLARE-FIREBASE.md` | a | Referências Google/Muse e configuração de e-mail/bindings, sem instruir Gmail ou revelar valores |
| `docs/STATUS.md` | a, com diário b/c | Reduzido ao estado atual/pendências; registros antigos resumidos em historico e íntegra acessível na revisão-base |
| `docs/VALIDACAO.md` | a, com diário b/c | Tabela de data/ambiente/resultado/evidência; diário antigo resumido e acessível na revisão-base |
| `docs/PLANO-FASES-2026-12-22.md` | b | Movido para historico com aviso de arquivo morto: preserva decisões/limites de quatro fases |
| `docs/MELHORIAS-DIRETORIAS-2026-12-26.md` | b | Movido para historico: decisões de acesso/Agenda e fases futuras não implementadas; regras superadas sinalizadas |
| `docs/MELHORIAS-2026-12-22.md` | c | Excluído: navegação, carga completa, histórico e rascunhos já incorporados ao manual/DESENVOLVIMENTO/QUOTAS; evidências antigas preservadas no Git |
| `docs/DEPENDABOT-2026-12-22.md` | c | Excluído: versões antigas superadas; manutenção em DESENVOLVIMENTO e decisões de Vite/artefatos/Vercel preservadas em historico/REGISTROS |
| `docs/MELHORIAS-API-PRODUTIVIDADE-2026-12-28.md` | c | Excluído: referência atual em CONECTOR-MUSE/GOOGLE/NOTIFICACOES/manual e evidências em VALIDACAO; indicação antiga de deploy pendente superada |
| `docs/preview.png` | a, recurso visual | Mantido byte a byte como ilustração do README, sem alegação de captura da versão atual |

## Documentos adicionados

- [README](README.md): índice de todas as referências vivas.
- [CONECTOR-MUSE](CONECTOR-MUSE.md): referência técnica única da API 1.4.0.
- Este inventário: registro da classificação, mudanças e redução.
- [historico/README](historico/README.md): aviso e índice do arquivo morto.
- [historico/REGISTROS](historico/REGISTROS-ATE-2026-12-28.md): resumo de evidências/decisões e links imutáveis aos diários completos.

Não se copiam integralmente os 188 KB dos dois diários para o arquivo morto: os resumos sustentam as afirmações atuais e os arquivos completos continuam recuperáveis em `git show e367967:docs/STATUS.md` e `git show e367967:docs/VALIDACAO.md`. As exclusões acima não expurgam histórico Git.

## Tamanho e conferência

Os tamanhos são bytes dos arquivos de `docs/`, incluindo subpastas e imagem, sem tamanho de diretórios ou compressão Git. A medição final aparece abaixo após a verificação. Nenhum arquivo de código, workflow, dependência, permissão ou dado operacional faz parte deste diff. Nenhum merge ou deploy manual foi executado.

Verificações locais desta revisão: 302 testes unitários/servidor em 42 arquivos aprovados com Node 24.12.0; 146 links internos, incluindo âncoras, conferidos sem erro; UTF-8 e `git diff --check` aprovados. O projeto não fornece lint Markdown. A CI do PR executa as demais suítes normais, sem publicação de branch de documentação.

| Conjunto | Antes (bytes) | Depois (bytes) | Redução |
| --- | ---: | ---: | ---: |
| `docs/` inteira, com histórico/imagem | 659,537 | 442,182 | 33.0% |
| Markdown de `docs/` | 372,332 | 154,977 | 58.4% |
| `STATUS.md` | 72,928 | 3,361 | 95.4% |
| `VALIDACAO.md` | 115,874 | 7,143 | 93.8% |
