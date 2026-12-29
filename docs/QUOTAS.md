# Consumo e limites operacionais

Referência revisada em 28/12/2026 contra a versão publicada `e367967`. Estimativas de código não são medições faturadas. As franquias são compartilhadas por projeto/conta; implantação e otimização não renovam cota esgotada. Firebase Spark, Cloudflare Workers e Supabase privado permanecem na infraestrutura existente, sem upgrade automático.

A mesa registra medições manuais dos consoles no painel, com data/período; alerta a partir de 80% do limite informado. O painel não consulta cobrança nem comprova saldo atual. Confira condições nos consoles e nas referências oficiais de [Firestore](https://firebase.google.com/docs/firestore/quotas), [Workers](https://developers.cloudflare.com/workers/platform/limits/) e [Supabase](https://supabase.com/docs/guides/platform/manage-your-usage).

## Leituras e atualização

A caixa usa `/api/v1/inbox`: propostas pendentes são consultadas uma vez e quadros necessários uma vez por requisição. Cada conta acompanha somente `inboxSignals/{uid}`; o sinal contém revisão, sem conteúdo privado. Autorização não fica em cache entre requisições. Mudanças e sinais são gravados atomicamente; uma alteração acrescenta pequena escrita por destinatário, sem escrita periódica quando nada muda.

O cliente agrupa sinais, mantém uma consulta em andamento e uma atualização pendente; abas ocultas/sem rede adiam consultas. A volta ao primeiro plano/rede revalida; consulta de segurança a cada 15 minutos. Cota esgotada interrompe tentativas automáticas até atualização explícita; falhas transitórias têm espera progressiva. Aprovar/ler aviso atualiza somente a caixa, sem reiniciar assinaturas de quadros/itens/membros.

No cenário sintético de `tests/inbox.test.ts` (12 quadros, sete propostas, dez avisos num quadro), cada atualização passou de 50 para 19 leituras REST. Uma hora visível sem mudanças passa de 60 para quatro consultas completas: 3.000 para 76 leituras estimadas nesse componente. Exclui assinatura/regras, outras telas, ações e Muse; não é redução garantida no total institucional. O backup acompanha trabalho a cada minuto, ocioso a cada 30 minutos, adiando em aba oculta.

Itens do quadro chegam em páginas de 100, com carga completa para liberar cálculos/filtros. Paginar não elimina memória/leitura proporcional ao conjunto. Histórico recente acompanha 30 registros por tarefa, com anteriores por cursor. Busca global/calendário são paginados no servidor. Widgets atualizam por botão e reutilizam a leitura de cada quadro selecionado.

## Muse e API 1.4.0

| Consulta/operação | Limite e implicação |
| --- | --- |
| Busca por quadro | Até 50 itens inspecionados por página; filtro vazio ainda pode ter cursor. Sem índice externo de texto integral |
| Contexto | Dez comentários por página e até 20 dependências; sem leitura ilimitada oculta |
| Documento textual | Até 100.000 caracteres e corpo até 250.000 bytes; escrita existente exige versão |
| Lote | Até 20 demandas, no máximo uma gravação por chamada; repetir mesmo corpo/operationId enquanto `hasMore:true`. Recibos evitam repetir efeitos, sem atomicidade do lote inteiro |
| Consulta em cache | Até 30 segundos, privada, com ETag e revalidação de conta/quadro. `X-Farol-Firestore-Requests` conta chamadas REST, não documentos faturados |
| Feed de eventos | Até 100 referências retidas por quadro; não é exportação integral do histórico |

[Contrato e cursores](CONECTOR-MUSE.md). Consultas autenticadas, URLs novas para revalidação e testes reais também consomem franquia.

`connector/overview` usa resumos privados mantidos na escrita. Estimativa sem retries: selected custa `2 + 2B` leituras (credencial/membro, B quadros e B resumos); all custa `2 + P + B` (P quadros da página, B autorizados ativos), até 100 quadros por página. Sete quadros selecionados custam até 16 leituras; todos os 12 na página, até 26. Ausentes/consultas vazias têm mínimos de cobrança.

Resumo ausente/incompleto retorna `ready:false`. A mesa prepara explicitamente uma página por quadro em Conector Muse, após liberação da cota. Cada POST de preparação inspeciona no máximo 50 itens ou 50 propostas do quadro, mais membro/quadro/resumo: até 53 leituras e uma escrita, sem conflito. Pronto: três leituras e nenhuma escrita. Não há backfill automático no deploy/cron/GET. Conflito concorrente exige reinício; resumo acima de 100.000 bytes fica indisponível sem bloquear a escrita de negócio ou apresentar total truncado.

A manutenção dos resumos acrescenta leituras de documentos alterados/quadros/guardas, e escrita do resumo/guarda por quadro afetado. `batchGet` reúne caminhos por chamada, mas não zera a cobrança por documento. A otimização desloca custo para a escrita. Resumos derivados não entram no backup; são recompostos pela restauração/escrita.

Renomeação de grupo suporta até 200 itens e 100 modelos; consulta um registro adicional para detectar excesso e retorna 422 sem aplicar se exceder. Commit atômico continua sujeito a limites de tamanho. Não usar essa ação como varredura.

## Integrações e agendador

Cron por minuto, oito fases: filas/GitHub, conexões, prazos, automações, backup, expiração, Push/e-mail, recorrência. Cada fase volta a cada oito minutos. Prazos: até 25 itens e até 12 quadros visitados, podendo parar antes pela margem de chamadas. Automações: até cinco eventos por rodada. Guarda cursor e retoma; não garante horário exato ou cota diária do aplicativo.

Agenda usa o item já lido: sem vínculo ou sem mudança não consulta Google novamente. Migração/refresh exigem leituras e escritas reais. Fallback volta a conferir a diretoria após pelo menos 15 minutos na passagem do scanner; falhas temporárias têm backoff. Lote de Agenda grava até 20 intenções, sem executar vinte sincronizações externas na mesma resposta. Diagnóstico das seis contas e pendências por quadro só consulta por ação explícita; não verifica consentimento ao vivo. [GOOGLE](GOOGLE.md).

Push comporta até cinco inscrições/conta e até três tentativas por inscrição. Diagnóstico pagina 20 avisos; um aceite não garante exibição. [NOTIFICACOES](NOTIFICACOES.md). E-mail agrupa até 50 registros, janela móvel de 15 minutos por conta/categoria e tetos internos conservadores de 100 tentativas/dia e 3.000/mês, incluindo testes/retries. São limites do código/configuração deste projeto, não promessa de plano comercial futuro. [EMAIL](EMAIL.md).

## Tetos das operações

| Área | Limite implementado |
| --- | --- |
| Quadro | Até 40 colunas; histórico paginado; cálculos após carga completa |
| Formulário/anexo | Um anexo de até 10 MB, texto de até 50.000 caracteres e corpo até 11 MB; limite por IP/honeypot |
| Widgets | Até 24; até 1.000 registros por consulta de quadro, sem anunciar agregação incompleta |
| Automação | Até dez regras/quadro, receitas até três etapas, uma criação, sem cascata |
| Reprogramação | Menos de 1.000 itens e até 100 sucessores; prévia e commit com revisão |
| Encaminhamentos | Até 30 ações e cinco destinos; revisão confirmada antes de gravar |
| Resumo semanal | Até 30 páginas de 100 registros por geração; sob demanda, sem fotografia transacional global |
| Evento/Produtos/Patrimônio | Listas de 100 por página e teto de 1.000; patrimônio até 200 movimentos/ficha; ficha até 750 KB |
| CSV Cora | Até 200 linhas por importação revisada; deduplicação não presume pagamento ou classificação |
| Visão externa | Até 100 itens/página; expiração até 90 dias, revogável; sem Financeiro/anexos/dados gerenciados |
| Offline | Até cinco quadros por conta, leitura identificada por horário, sem fila de escrita |
| Backup | 100 registros por página, até 10 MB por JSON, três cópias completas e uma em construção |

Custos operacionais detalhados das decisões de 22/12 estão preservados na [revisão anterior de QUOTAS](https://github.com/contatoaaaclp-design/gestao/blob/e367967/docs/QUOTAS.md); o [plano arquivado](historico/PLANO-FASES-2026-12-22.md) registra o desenho. Sem medição de carga real não se amplia teto nem se declara operação ilimitada.
