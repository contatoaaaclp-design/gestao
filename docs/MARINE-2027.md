# Gestão Marine 2027 — entrega e conferência

Atualização: a pedido do usuário, o visual original do Gestão foi restaurado. A identidade Retrô surf abaixo registra a versão anterior; dados, estrutura e permissões foram preservados.

Sistema da AAA XXVI DE NOVEMBRO (AAACLP), associação atlética acadêmica da UNESP Litoral Paulista, pessoa jurídica própria, em São Vicente/SP. Não é órgão da UNESP. Mandato: 01/01/2027 a 31/12/2027.

Endereço: https://gestao.aaaclp-gestao.workers.dev/app

## Implementado

- Tema Retrô surf: creme `#F5EEDD`, azul profundo `#071C30`, aqua `#28D7D1` e azul-esverdeado `#2F9BB0`; ícones PWA atualizados. Interface pt-BR, BRL e datas no fuso America/Sao_Paulo.
- Doze quadros: seis compartilhados, FINANCEIRO exclusivo da mesa e cinco quadros de diretoria. O seed cria estrutura, equipes e convites, sem itens de exemplo.
- Mesa na conta `contato.aaaclp@gmail.com`, com os quatro cargos e nomes informados. As pessoas podem ser indicadas como responsáveis em demandas sem criar contas de login adicionais.
- Cinco contas institucionais de diretoria, com equipe e diretoria correspondentes. Financeiro é bloqueado pelo servidor e pelo Firestore, inclusive quando há associação indevida de membro/equipe. O cliente obtém a lista autorizada pela API; listagem direta de quadros no Firestore é reservada a administradores.
- Diretorias editam seu próprio quadro e demandas atribuídas a elas nos compartilhados. Estrutura, documentos e automações dos compartilhados ficam sob controle da mesa. Reatribuições entre diretorias e alterações de permissões exigem a mesa.
- Convites com validade de sete dias, resgatados no primeiro login Google. Suspensão preserva os registros e impede novas consultas, escritas e execução de propostas de origem. Uma conta institucional de diretoria não pode ser promovida a administradora.
- Status: Não iniciado, Em andamento, Parado, Bloqueado, Feito. Prioridades: Baixa, Média, Alta, Urgente. Diretoria, notas, link, pessoa responsável e prazo opcional nos itens.
- Resumo diário com reuniões datadas e pendências abertas; Minhas demandas por conta/pessoa e diretoria; painel Precisa de atenção para a mesa. Parado há sete dias é o critério inicial do alerta, explicitado na interface; não gera prazo nem compromisso.
- Encaminhamento de ata gera subtarefa na reunião e demanda no quadro escolhido, com vínculo estável e proteção contra repetição. Exige link da ata no Google Drive e conferência humana da Agenda. Sem prazo na ata, ambos os itens ficam sem prazo.
- Modelos reutilizáveis a partir de itens reais. Cada aplicação cria demanda sem copiar responsável ou datas. Não há agendamento recorrente automático presumido.
- Apenas a Copa UNESP tem período confirmado de 2027: 04–07/09/2027 em São Vicente. Aparece como referência no quadro e em seu calendário, sem criar itens artificiais ou eventos Google. Outros eventos não recebem data automática.
- Conector Muse preservado: chave individual com hash no servidor, validade, revogação, escopos e quadros selecionados. Diretoria nunca ganha acesso ao financeiro pela credencial. Escritas continuam propostas pendentes, com nome da credencial, horário, antes/depois e conferência de versão.
- Consulta Muse por status, diretoria (`department`), conta responsável (`owner`), intervalo de prazo (`dueBefore`, `dueAfter`) e vencidos (`overdue=true`), com paginação. Detalhes incluem comentários e subtarefas. O conector não aprova, exclui, altera permissões ou envia e-mail.
- CSV completo do quadro, JSON por quadro e backup geral paginados. Modelos são incluídos. O backup da mesa também preserva originais privados da importação; backups de diretoria não os recebem. Restauração só em destino sem quadros, validada em testes e em um espaço isolado no emulador Firestore.
- Cotas: painel da mesa registra leituras dos consoles com período e data; alerta a partir de 80% do limite informado. Não inventa percentuais, não conecta cobrança e não ativa planos pagos.

## Importação do arquivo fornecido

Origem local: `gestao-import-monday-73-itens.json`. Conteúdo real e relatórios detalhados não entram no Git.

| Quadro | Itens na origem |
| --- | ---: |
| PRIMEIRO SEMESTRE 2027 | 23 |
| SEGUNDO SEMESTRE 2027 | 20 |
| COPA UNESP 2027 — SÃO VICENTE | 11 |
| INTER 2027 | 8 |
| ATAS E REUNIÕES 2027 | 4 |
| MARKETING E INSTAGRAM 2027 | 7 |
| Total | 73 |

Grupos, títulos, notas e links são preservados. IDs permanentes derivam do `external_id` fornecido. Reexecutar não cria duplicatas nem sobrescreve alterações já feitas no Gestão.

Importação executada em produção em 20/12/2026: **73/73 verificados, todos os seis quadros conferidos**. Segunda execução: **zero itens criados e 73 existentes verificados**, sem duplicação. A estrutura contém 12 quadros e seis equipes; os seis quadros adicionais permaneceram sem itens fictícios.

Conforme confirmação do usuário, os três prazos 01/03/2027 ficam vazios. Datas originais, status `confirmed`, responsável sem correspondência e diretoria `Geral` permanecem nos originais para a mesa conferir. Estados sem correspondência usam Não iniciado e recebem observação de confirmação. Responsáveis não identificados não são atribuídos a pessoas presumidas.

`extra_monday` contém orçamento: é preservado em `migrationSources`, exclusivo da mesa pela API, e não é copiado para células compartilhadas. Relatórios ficam em `.migration/marine-dry-run.json`, `.migration/marine-report.json` e no painel Configurações da mesa. O resultado de produção deve registrar `totalVerified: 73` e `match: true`.

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = "$env:USERPROFILE\.config\gestao\firebase-backend.json"
npm run seed:marine                  # simulação, sem itens
npm run import:marine -- 'C:\caminho\gestao-import-monday-73-itens.json'
npm run import:marine -- 'C:\caminho\gestao-import-monday-73-itens.json' --apply --date-policy=confirm
```

## Como testar os seis critérios

| Critério | Procedimento e resultado esperado |
| --- | --- |
| 1. Mesa e diretorias | Entrar com a conta da mesa: 12 quadros, incluindo FINANCEIRO. Sair e entrar com cada diretoria: seis compartilhados e o quadro próprio. Editar demanda atribuída à diretoria funciona; item alheio e financeiro são negados. Testes de servidor e regras exercitam os bloqueios; o login nas seis contas reais requer seus titulares. |
| 2. Os 73 itens | Na mesa, Configurações → Conferência da importação monday. Conferir as seis contagens acima e baixar o relatório. Reexecutar o importador: zero novos itens e 73 verificados. |
| 3. Encaminhamento | Em ATAS E REUNIÕES, abrir reunião, salvar link real de ata no Drive. Preencher encaminhamento, diretoria e quadro de destino, conferir Agenda e deixar prazo vazio. Confirmar subtarefa e demanda de destino sem prazo. |
| 4. Muse com confirmação | Gerar chave com leitura/propostas e selecionar quadros. Usar OpenAPI HTTPS `/api/v1/openapi.json`; listar vencidos com `overdue=true`. Propor atualização: o item permanece igual. Na caixa de entrada, conferir antes/depois e confirmar como pessoa. |
| 5. Revogação | Criar proposta pendente, revogar a credencial em Configurações e repetir consulta: 401. Aprovação da pendente é negada; o item permanece igual. Suspensão do usuário também bloqueia a origem. |
| 6. Tema e celular | Abrir site no celular, navegar pelos quadros e detalhes. Android: Instalar aplicativo. iPhone: Safari → Compartilhar → Adicionar à Tela de Início. Confirmar ícone, cores e abertura em janela própria. |

## Pendências e limites reais

- A etapa Agenda no encaminhamento é uma conferência manual. Consultas autenticadas Gmail/Agenda foram registradas em 21/12/2026 no [guia de uso](GUIA-DO-GESTAO.md); envio e criação de eventos ainda exigem validação real e confirmação de conteúdo/horários. Não há evento automático para prazo desconhecido.
- Muse precisa ser cadastrado e testado na conta real. Instagram `@aaa_clp` deve ser conectado externamente somente ao Muse da mesa; o Gestão não implementa publicação no Instagram nem disponibiliza essa integração para diretorias.
- Supabase configurado em 21/12/2026, com bucket privado e segredos no Worker; o [guia de uso](GUIA-DO-GESTAO.md) registra a verificação do Storage e a pendência de upload pela sessão real. Links já existentes na origem são preservados, inclusive os do monday. Migrá-los para pastas reais do Drive depende dos arquivos e URLs corretos; não são fabricados links.
- Monitoramento automático das cotas totais dos provedores não está conectado. As medições do painel são manuais e podem ficar desatualizadas; o alerta depende da última leitura registrada.
- Consultas do resumo diário limitam-se a 1.000 itens por quadro e mostram aviso ao atingir o limite. Detalhes do conector retornam até 100 comentários e 100 subtarefas por item. Listagens de itens devem seguir `nextPageToken`, mesmo quando uma página filtrada vier vazia.
- A instalação física do PWA e o login nas contas reais precisam de confirmação por seus titulares. Testes de navegador usam Chromium em desktop e celular, não instalação nativa em um aparelho.
- Backup não inclui senhas, tokens OAuth ou arquivos binários. Firebase Authentication e anexos precisam ser restabelecidos separadamente. Atas em Drive continuam no Drive.

Nada nesta entrega contrata planos pagos. Produção usa Firebase Spark, Cloudflare Workers e Supabase privado para anexos. Os limites reais dos provedores continuam se aplicando.

## Continuidade e operação — itens 4 a 14

A mesa dispõe de backup completo de dados, gerado mensalmente pelo Worker, e acionamento manual na aba Dados e arquivos. São preservadas três cópias; baixar e guardar no Drive institucional quando avisado (mais de 35 dias, ou ausência de cópia). [Restauração, Auth, anexos e cotas gratuitas](BACKUP-E-RESTAURACAO.md). Confirmar privacidade do bucket e acesso exclusivo da mesa com contas reais antes de considerar a rotina validada.

Item 5: preparar 2027 → 2028 em Configurações → Troca de gestão. A mesa revisa contas de saída, convites e opção de copiar abertos antes de iniciar; o plano e os registros de execução persistem entre sessões. Consultar os quadros antigos em Dados e arquivos, respeitando Financeiro/diretorias. Conferência de titularidade e recuperação institucional obrigatória conforme [TROCA-DE-GESTAO.md](TROCA-DE-GESTAO.md).

Item 6: caixa de entrada avisa a mesa e a diretoria dona do quadro sobre propostas; confirmação deve ocorrer em sete dias. Responsáveis recebem lembretes três dias antes, no dia e um dia após o prazo, sem configuração por quadro. [Push opcional e validação](NOTIFICACOES.md).

Item 7: o quadro FINANCEIRO da mesa abre o livro de lançamentos. Informar data, descrição, entrada/saída, valor pt-BR, categoria, evento/diretoria, Pix/transferência/dinheiro/cartão e link HTTPS do comprovante. Saldo considera todos os registros; totais mensais usam São Paulo; o filtro altera a lista, saldo filtrado e CSV, preservando o saldo geral. Novos anos começam sem lançamentos financeiros antigos. Não importa extratos nem movimenta contas bancárias. Conferir saldo com a tesouraria real antes de uso oficial.

Item 8: mesa confere commit e data na tela Sobre e o registro de publicação em STATUS. Configurar ambiente production/segredos com a conta institucional e revisar o PR documental após cada publicação. Ver [DEPLOY.md](DEPLOY.md). Código implementado e deploy concluído não comprovam validação com a mesa/diretorias reais.

Item 9: a busca superior agora consulta no servidor todos os quadros acessíveis, além dos itens carregados, incluindo histórico permitido. Financeiro só retorna à mesa. Conferir com as cinco diretorias que nomes/notas de quadros restritos não apareçam. Busca faz varredura paginada; consultar cotas de leitura em uso real.

Item 10: Calendário na navegação reúne prazos e campos de data de reunião de todos os quadros ativos permitidos. O filtro seleciona a diretoria atribuída ao item ou dona do quadro; itens sem data não ganham prazo inventado. Conferir agenda consolidada com mesa/diretorias reais. Eventos externos Google continuam no fluxo de integração já existente; esta tela consolida os registros do Farol.

Item 11: salvar uma demanda como modelo e configurar Recorrência na aba de modelos. Marcar “Gerar automaticamente”, frequência, primeira data e responsável (opcional). A primeira data é o prazo da ocorrência. Se estiver no passado, o cron recupera uma ocorrência por ciclo até alcançar o presente. Recorrência mensal preserva o dia original (dia 31 vira último dia de fevereiro, retornando ao dia 31 em março). Desmarcar pausa novas ocorrências. Criador sem permissão, responsável suspenso ou quadro encerrado impedem geração; revisar configuração na passagem de gestão. Modelo/recorrência integram backup; não são copiados automaticamente ao novo ano.

Item 12: CRM, desenvolvimento e atendimento/tickets ficam fora da navegação da Marine por padrão; a mesa pode ativá-los em Configurações → Módulos. Esconder é apenas organização da interface, sem apagar dados/código ou ampliar acesso a quadros. Confirmar a preferência compartilhada em sessões reais distintas.

Item 13: CI verifica acessibilidade crítica nas telas principais, com demonstração local e dois perfis. Conferir também navegação por teclado/leitor de tela, zoom e formulários autenticados com contas reais. Relatórios não críticos ficam disponíveis para acompanhamento, conforme [ACESSIBILIDADE.md](ACESSIBILIDADE.md).

Item 14: revisar semanalmente os PRs Dependabot de pacotes e Actions. Conferir changelog, testes e compatibilidade antes de mesclar; não há aprovação/merge automático. Manter administradores, alertas e recuperação do repositório sob a conta institucional.

## Publicação de 21/12/2026

Versão disponível em https://farol.aaaclp.com, commit `abae537c8e9d9b110805c69d298f744fd7ec4f289a43effc592cee8bd55c937a`. Cloudflare/Firebase publicados com a conta institucional; backup de 12 quadros/73 itens preservado e Web Push configurado como opção voluntária. A conferência no domínio real cobriu página pública, demonstração, calendário, Sobre, OpenAPI e proteção anônima. Login/fluxos reais da mesa e diretorias continuam pendentes, conforme [VALIDACAO.md](VALIDACAO.md).


## Formulários configuráveis — 22/12/2026

Implementado localmente: editor de campos extras e mapeamento de colunas, ordem, ajuda, obrigatoriedade, grupo, confirmação, abertura/encerramento, e-mail válido opcional, link revogável/regenerável, contagem e CSV de respostas. Cada envio guarda respostas e rótulos no item. Anexo de até 10 MB é enviado pelo servidor ao bucket privado; download continua exigindo acesso ao quadro. Honeypot, limite por IP (independente de regeneração do link), 50.000 caracteres e limite de 11 MB no corpo protegem a coleta sem serviços pagos. Um anexo por resposta.

Arquivos principais: `shared/forms.ts`, `shared/model.ts`, `worker/forms.ts`, `worker/index.ts`, `src/PublicFormSettings.tsx`, `src/BoardView.tsx`, `src/ItemDetail.tsx`, `tests/forms.test.ts`, `e2e/public-form.spec.ts`.

Verificação local do item 1: 90 testes unitários, 12 de regras Firestore em emulador isolado na porta 18089, 32 e2e existentes mais 2 do formulário (desktop/celular), 36 de acessibilidade e 12 PWA aprovados (3 cenários PWA ignorados conforme perfil); build aprovado. O e2e usa handlers reais com banco e transporte Supabase simulados; não comprova infraestrutura remota. A primeira execução axe perdeu o servidor compartilhado; repetição isolada aprovou 36/36. A porta 8080 não atendia ao emulador; usada instância na 18089.

Pendente com contas institucionais reais: mesa e Produtos configurarem e enviarem o formulário; comprovar upload/download privado no Supabase, bloqueio de Eventos e demais diretorias sem acesso, exportação, limites por IP e encerramento. Sem publicação ou validação em produção nesta execução.


## Uso de categorias na Marine — 22/12/2026

Implementação local disponível para configurar **Modalidade** como seleção na Copa UNESP 2027, **Etiquetas** para organização dos pedidos de Produtos e **Moeda** para valores operacionais. Nenhuma coluna foi criada automaticamente nos 12 quadros reais. A mesa ou a diretoria que edita o quadro define as opções e cores; usuários sem essa permissão continuam sem alterar a estrutura. Financeiro permanece restrito à mesa e conserva o livro de lançamentos.

As opções podem ser filtradas e a seleção pode organizar tabela/Kanban. Renomear atualiza itens e modelos de recorrência; excluir mostra quantos registros serão afetados, remove apenas o valor escolhido e registra o histórico de cada item. Os formulários públicos também podem mapear seleção, etiquetas e moeda para essas colunas. Anexos e respostas não ficam acessíveis por links públicos de leitura.

Testado localmente no item 2: 97 unitários, 13 regras, 36 e2e, 36 acessibilidade e 12 PWA aprovados (3 PWA ignorados por perfil), build e dry-run do Worker. Arquivos de implementação e testes relacionados estão listados em STATUS. Validar com as contas institucionais da mesa, Produtos, Esportes e uma diretoria sem acesso: edição de opções, contagem na exclusão, histórico, formulário com colunas, recorrência, CSV, restauração e proposta Muse com revisão. Não validado em produção.


## Credenciais institucionais do Muse — 22/12/2026

Implementado localmente o alcance **Todos os quadros acessíveis, inclusive futuros**, validade **Sem expiração** e perfil **Acesso completo: execução direta e exclusão**. Para a mesa, esse conjunto permite criar novos quadros e operar seus dados sem propostas intermediárias. Para uma diretoria, o acesso permanece limitado aos seus quadros/demandas e não permite criar quadros nem acessar Financeiro. O modo de consulta e o modo de propostas continuam disponíveis separadamente.

Usar conta institucional da mesa/diretoria. Credencial sem prazo não ignora revogação, suspensão, perda de permissões ou troca de gestão. Chaves antigas não são ampliadas automaticamente; gerar outra com as opções desejadas e substituir no armazenamento seguro do Muse. Reimportar o OpenAPI publicado para descobrir os novos métodos.

Validação local: 110 unitários, 13 regras, 38 e2e, 36 acessibilidade e 12 PWA aprovados (3 PWA ignorados conforme perfil), build e dry-run do Worker. A criação/edição/exclusão pelo Muse real e o bloqueio entre contas institucionais ainda precisam de teste após publicação. Dados reais e produção não foram modificados nesta entrega.
