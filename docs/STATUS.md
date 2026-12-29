# Estado atual do Farol

Revisão de 28/12/2026. Produção: **https://farol.aaaclp.com/app**, commit **`e367967`**, API do conector **1.4.0**. Frontend `/version.json` e API `/api/v1/version` conferidos no mesmo SHA; status configurado e OpenAPI responderam 200 nesta revisão. A API informa publicação em **28/12/2026, 22h07min35s de São Paulo** (29/12, 01:07:35 UTC).

O [pipeline 52421701046](https://github.com/contatoaaaclp-design/gestao/actions/runs/52421701046) concluiu check e deploy. Dependências consolidadas pelo [PR #54](https://github.com/contatoaaaclp-design/gestao/pull/54) já estão publicadas. Evidências e limites por funcionalidade: [VALIDACAO](VALIDACAO.md); uso oficial: [manual](GUIA-DO-GESTAO.md); documentos vivos: [índice](README.md).

## Disponível

- Quadros e demandas com permissões por diretoria, busca, cartões, visualizações salvas, edição em lote com prévia/retomada, histórico e rascunhos.
- Propostas Muse de sete dias, confirmação humana, transferência confirmada pelo destino ou mesa. API 1.4.0 com busca/contexto, documentos em texto e lotes; credenciais respeitam o perfil autorizado.
- Agenda por diretoria, horários/fuso, migração sem cópia adicional, fallback para a mesa e diagnóstico das seis contas. Drive por dono do quadro, anexos privados e ata PDF/TXT confirmada.
- Caixa de entrada, Push opcional de até cinco aparelhos por conta e e-mail transacional com fila e preferências.
- Financeiro restrito à mesa, orçamento/CSV Cora com revisão, Produtos, modo evento/QR, patrimônio, ofícios e retrospectiva.
- Formulários configuráveis, modelos, recorrências, automações, backup paginado, arquivo anual e troca de gestão.
- PWA instalável e leitura offline limitada. CRM, desenvolvimento e atendimento podem ser habilitados pela mesa em Módulos; Gmail não integra o fluxo Google atual.

## Validação e próximos passos

Agenda/PDF da mesa e consultas no aplicativo Muse foram conferidos em 28/12; lote/documento/conflitos passaram por HTTP autenticado. Push automático foi recebido em um Android com o app fechado; teste de e-mail recebido pela mesa em 23/12.

Prioridades de uso institucional: **formulário/QR em operação real; outras contas Google com transferência/fallback/reconexão; Push em mais aparelhos**, incluindo Safari/iPhone e aparência física do badge. Conferências administrativas de restauração, passagem anual, dados financeiros e operações institucionais têm roteiro e limites em [VALIDACAO](VALIDACAO.md); não são presumidas pela aprovação da CI.

Limites atuais: sem sincronização Google → Farol, Google Docs nativo, Gmail, envio bancário automático ou escrita offline. Agendador em lotes não promete latência fixa. Cotas são compartilhadas e medidas nos consoles; nenhum plano pago novo.

Decisões e evidências antigas ficam no [histórico](historico/README.md). Pedidos futuros ainda não implementados estão resumidos ali, sem apresentá-los como recursos disponíveis.

O pipeline existente ainda acrescenta registros de release a este arquivo. Sem alterar código nesta tarefa, futuras revisões devem manter aqui apenas o estado vigente e consolidar evidências no histórico; o texto automático genérico de homologação pendente não substitui a tabela por funcionalidade de VALIDACAO.
