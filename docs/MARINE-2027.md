# Gestão Marine 2027 — referência institucional

Revisado em 28/12/2026 contra `shared/marine.ts`, permissões e a versão publicada `e367967`. Manual oficial: [GUIA-DO-GESTAO](GUIA-DO-GESTAO.md). Endereço: https://farol.aaaclp.com/app.

AAA XXVI DE NOVEMBRO (AAACLP), associação atlética acadêmica da UNESP Litoral Paulista, pessoa jurídica própria em São Vicente/SP; não é órgão da UNESP. Gestão de 01/01/2027 a 31/12/2027, datas em America/Sao_Paulo e moeda BRL. A interface usa a identidade roxa do Farol; a antiga descrição Retrô surf não é o tema atual.

## Estrutura e responsabilidades

O seed define 12 quadros: PRIMEIRO SEMESTRE 2027, SEGUNDO SEMESTRE 2027, COPA UNESP 2027 — SÃO VICENTE, INTER 2027, ATAS E REUNIÕES 2027, MARKETING E INSTAGRAM 2027, FINANCEIRO e cinco quadros de diretoria. Define seis equipes/contas institucionais, listadas no [manual](GUIA-DO-GESTAO.md#acesso-e-contas), sem semear demandas fictícias. Não é uma contagem atual de dados em produção.

A mesa administra, diretorias editam seu quadro e suas demandas nos compartilhados; estrutura/documentos/automações compartilhados ficam com a mesa. FINANCEIRO é restrito à mesa no servidor e nas regras. Diretoria explícita determina edição de demanda; transferência exige confirmação do destino ou mesa. Cadastro suspenso preserva autoria. Convites valem sete dias, sem envio automático de e-mail. A pessoa indicada no item não cria uma conta de login.

CRM, desenvolvimento e atendimento ficam ocultos por padrão na operação Marine; a mesa pode ativar Módulos sem mudar dados/acessos. Agenda por diretoria e Drive por dono do quadro têm regras distintas: [GOOGLE](GOOGLE.md). Muse 1.4.0 respeita o perfil da credencial: [CONECTOR-MUSE](CONECTOR-MUSE.md).

## Importação de 20/12/2026 — referência histórica

| Quadro da origem | Itens verificados |
| --- | ---: |
| PRIMEIRO SEMESTRE 2027 | 23 |
| SEGUNDO SEMESTRE 2027 | 20 |
| COPA UNESP 2027 — SÃO VICENTE | 11 |
| INTER 2027 | 8 |
| ATAS E REUNIÕES 2027 | 4 |
| MARKETING E INSTAGRAM 2027 | 7 |
| Total | 73 |

Arquivo de origem `gestao-import-monday-73-itens.json`, mantido fora do Git. IDs derivam de `external_id`; a reexecução verificou 73 existentes e criou zero. Essa importação não sincroniza alterações futuras do monday. Grupos, notas e links antigos foram preservados, sem fabricar links Drive.

Por decisão do usuário, os três prazos 01/03/2027 ficaram vazios. Datas originais, estados `confirmed`, responsável sem correspondência e diretoria `Geral` ficam nos originais privados para conferência da mesa; campos sem correspondência não viram pessoas/datas presumidas. Orçamento `extra_monday` está em `migrationSources`, exclusivo da mesa, fora das células compartilhadas. Relatórios privados ficam em `.migration/` e na conferência administrativa do app.

Somente a Copa tem período de referência confirmado no seed: 04–07/09/2027, São Vicente. Não cria eventos Google nem determina datas dos demais eventos. Comandos de seed/importação são manutenção de dados e estão em [DESENVOLVIMENTO](DESENVOLVIMENTO.md), não são passos de primeiro acesso.

## Operações e limites

Modo evento tem delegações, alojamentos, transporte, pessoas/QR e turnos, restritos aos perfis operacionais autorizados. QR é local, exige validação autenticada no evento e pode ser revogado. Produtos usa preço/custo/Pix informados e confirmação humana de pagamento antes da baixa; não há recebimento bancário automático. Financeiro oferece extrato confirmado, previsão/realizado, CSV Cora com prévia e conciliação. Patrimônio registra empréstimo/devolução; ofícios exigem contador anual conferido e preservam números cancelados. Retrospectiva/encerramento exige revisão da mesa.

Encaminhamentos de ata são revisados antes de criar demandas nos destinos. Fechamento semanal é manual, sexta após 17h30 em São Paulo, a partir de 08/01/2027; não há relatório semanal automaticamente fechado. Modelos, recorrências e formulários têm operação no manual. [QUOTAS](QUOTAS.md) reúne os tetos; o [plano arquivado](historico/PLANO-FASES-2026-12-22.md) preserva as decisões originais.

Backup, arquivo e passagem anual: [BACKUP-E-RESTAURACAO](BACKUP-E-RESTAURACAO.md) e [TROCA-DE-GESTAO](TROCA-DE-GESTAO.md). Resultados reais e conferências abertas: [VALIDACAO](VALIDACAO.md). Não se presume revisão institucional de extrato, estoque, contador de ofícios ou documentação de evento pela mera existência das telas.
