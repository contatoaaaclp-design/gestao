# Guia do Farol: uso, configuração e pendências

Documentação revisada em **21/12/2026** conforme o código e os registros de validação do projeto. O inventário inicial de contas e dados foi conferido em 20/12/2026; configurações posteriores têm suas datas indicadas abaixo. A revisão documental não representa uma nova verificação das contas reais.

**Marca e endereço atualizados em 21/12/2026:** Farol, com logo monocromática no site e arte colorida no PWA. O endereço antigo redireciona para o novo, preservando caminhos e consultas. O novo hostname foi adicionado aos domínios autorizados do Firebase. O Worker continua chamado `gestao` para manter os segredos e o agendamento existentes. Instale o PWA a partir do novo endereço; instalações no domínio antigo pertencem à origem anterior.

**Abra o sistema:** https://farol.aaaclp.com/app

O visual original roxo está ativo. A restauração do design preservou os quadros, itens, equipes e regras de acesso já configurados. O sistema é uma implementação própria; não tem paridade integral com todos os recursos pagos do monday.

## 1. O que está pronto e o que falta

| Parte | Situação conferida | O que você precisa fazer |
| --- | --- | --- |
| Site e API | Publicados em HTTPS na Cloudflare | Usar o endereço acima |
| Firebase | Projeto `gestao-189af`, login Google habilitado, Firestore, regras e credenciais do servidor configurados | Concluir o primeiro acesso real |
| Dados | 12 quadros, 6 equipes e 73 itens importados; reimportação sem duplicatas | Conferir responsáveis, diretorias, status e datas pendentes |
| Acessos | Seis convites preparados; nenhum membro ativado na conferência | Entrar primeiro com a conta da mesa e depois com as diretorias |
| PWA | Instalação, ícones, atualização e tela de reconexão implementados e testados em navegador | Instalar e conferir em um celular real |
| Muse | API OpenAPI e fluxo de propostas implementados; validação completa com conta real pendente | Conferir a credencial e testar o conector no Muse |
| Anexos | Supabase configurado em 21/12/2026; bucket privado, limite de 10 MB e segredos publicados | Usar a aba Arquivos de um item |
| Gmail e Agenda | Conta Google conectada; consultas autenticadas de Gmail e Agenda verificadas em 21/12/2026 | Usar a Central de comunicação; envio e criação de eventos exigem confirmação |
| Integração GitHub | Código implementado; credenciais OAuth ausentes e nenhuma conta conectada | Configurar somente se quiser sincronizar issues/PRs |
| Cotas | Painel de medições manuais; nenhuma leitura registrada | Consultar os consoles e registrar as medições |
| Backups | Exportação disponível; restauração de dados testada no emulador | Fazer seu primeiro backup operacional |

O login Google usado para entrar no site **não conecta Gmail nem Agenda**. A autorização GitHub usada para desenvolver este repositório também **não conecta a integração GitHub dentro do aplicativo**.

## 2. Seu primeiro acesso

1. Abra o endereço do sistema e clique em **Entrar com Google**.
2. Escolha `contato.aaaclp@gmail.com`. Essa é a conta administrativa da mesa.
3. O sistema tenta resgatar o convite automaticamente. Se aparecer acesso pendente, clique em **Verificar convite** e atualize a página.
4. Confira os 12 quadros e o acesso ao FINANCEIRO.
5. Não use **Explorar demonstração** para registrar trabalho real: esse modo usa exemplos e salva alterações apenas naquele navegador.

Os seis convites atuais vencem em **27/12/2026**, por volta de 19h18 em Brasília. Convite expirado precisa ser renovado; repetir a importação não renova convites existentes. Se o convite da mesa expirar antes do primeiro acesso, será necessário recuperar o administrador pelo procedimento de provisionamento do projeto. Depois que a conta administrativa estiver ativa, os demais convites podem ser renovados pelo painel.

### Contas e permissões atuais

| Conta Google | Perfil | Acesso |
| --- | --- | --- |
| `contato.aaaclp@gmail.com` | Mesa / administradora | Todos os quadros, financeiro, equipes, convites e configurações administrativas |
| `esportes.aaaclp@gmail.com` | Esportes | Quadro próprio e seis compartilhados |
| `eventos.aaaclp@gmail.com` | Eventos | Quadro próprio e seis compartilhados |
| `social.aaaclp@gmail.com` | Marketing | Quadro próprio e seis compartilhados |
| `socio.aaaclp@gmail.com` | Sociocultural | Quadro próprio e seis compartilhados |
| `produtos.aaaclp@gmail.com` | Produtos | Quadro próprio e seis compartilhados |

Cada diretoria edita seu quadro e as demandas atribuídas a ela nos compartilhados. Lê as outras demandas compartilhadas, mas não as edita. O financeiro permanece exclusivo da mesa. As contas institucionais de diretoria não podem ser promovidas a administradoras pelo painel.

Os nomes das quatro pessoas da mesa podem ser usados no campo **Pessoa responsável**, sem criar quatro contas de login. A conta autenticada e a pessoa indicada como responsável são informações diferentes.

Em **Configurações → Equipe**, a mesa gerencia convites e suspensão de membros. Ao convidar alguém, informe a diretoria correta. Suspender um acesso preserva itens e histórico; novas operações e propostas da origem suspensa são bloqueadas.

## 3. Como usar no dia a dia

### Quadros e itens

1. Na lateral, abra **Gestão do trabalho** e escolha um quadro.
2. Use **Novo item** ou a linha de adição de um grupo para criar uma demanda.
3. Preencha nome, diretoria e responsável quando conhecidos. Use a pessoa responsável para indicar um nome sem criar outra conta.
4. Preencha o prazo somente quando houver uma data definida. Deixar sem prazo é permitido.
5. Abra os detalhes pelo botão do item para descrição, notas, link, subtarefas, comentários, histórico, tempo e anexos.

Status: **Não iniciado, Em andamento, Parado, Bloqueado, Feito**. Prioridades: **Baixa, Média, Alta, Urgente**.

Alterações rápidas na tabela são enviadas ao servidor. Nos detalhes, use **Salvar alterações**. Documentos têm salvamento explícito. Se outra pessoa alterar um item durante sua edição, o sistema pode pedir que você reabra a versão atual antes de salvar.

| Visualização/recurso | Para que serve | Limite importante |
| --- | --- | --- |
| Quadro principal | Editar demandas, grupos e colunas | Começa com 100 itens; carregue mais quando necessário |
| Kanban | Ver o trabalho por status | Usa os itens carregados do quadro |
| Calendário | Visualizar datas preenchidas | Não determina datas nem cria eventos Google automaticamente |
| Gantt | Ver início, prazo e dependências | Não reprograma datas dos sucessores automaticamente |
| Painel e carga de trabalho | Ver indicadores e estimativas | O painel local considera a seleção carregada; não representa consumo de cotas dos provedores |
| Documentos | Guardar texto colaborativo ligado ao quadro | Editor de texto com salvamento; não substitui o Google Docs |
| Comentários e menções | Registrar conversas e mencionar membros | A edição respeita as permissões da demanda |
| Lixeira/arquivamento | Retirar itens do uso diário e restaurá-los | Arquivar não é apagar definitivamente o histórico |
| Filtros e ordenação do quadro | Organizar as demandas carregadas | Carregue mais itens quando necessário |
| Busca global | Encontrar nomes, descrições e notas em todos os quadros acessíveis, inclusive arquivo histórico | Digite pelo menos dois caracteres; a consulta é paginada no servidor e mostra resultados progressivos |

As áreas **CRM e vendas**, **Desenvolvimento** e **Atendimento** estão implementadas, mas ficam ocultas por padrão na produção. A mesa pode ativá-las em **Configurações → Módulos na navegação**. Os 73 itens importados estão em quadros de trabalho; não foram criados exemplos nos outros módulos em produção. Ocultar um módulo preserva dados e permissões.

O **Calendário** da navegação reúne prazos e reuniões dos quadros ativos acessíveis, com filtro por diretoria. Ele consulta todas as páginas no servidor e não inclui o arquivo histórico. Datas não preenchidas continuam ausentes; essa tela não consulta a agenda particular do Google.

### Minhas demandas e visão geral

- **Minhas demandas** permite consultar por conta/pessoa e por diretoria.
- **Visão geral** inclui resumo diário e pendências abertas dos quadros acessíveis.
- Para a mesa, **Precisa de atenção** reúne demandas vencidas, bloqueadas ou com status Parado sem atualização há sete dias, agrupadas por diretoria.
- Use **Atualizar** para consultar o resumo novamente. Essa consulta limita-se a 1.000 itens por quadro e informa quando atinge o limite.

### Atas e encaminhamentos

1. Abra **ATAS E REUNIÕES 2027** e registre a reunião.
2. Informe a data apenas se conhecida e salve o link real da ata no Google Drive.
3. Nos detalhes, use **Reunião → ata → Agenda → Farol**.
4. Preencha o encaminhamento, a diretoria e o quadro de destino; responsável e prazo ficam vazios quando a ata não os definir.
5. Confira a Agenda e marque a confirmação humana.
6. Clique em **Registrar encaminhamento**. O sistema cria uma subtarefa na reunião e uma demanda vinculada no destino.

A conferência da Agenda é manual nesse fluxo. O botão não cria eventos no Google. O arquivo da ata permanece no Drive; o Farol guarda o link.

### Demandas recorrentes e automações

- Em um item real já salvo, clique em **Salvar item como modelo reutilizável**. Depois abra **Modelos → Usar modelo** para criar uma demanda manualmente, sem responsável ou datas presumidos.
- Para geração automática, na seção **Recorrência do modelo**, escolha frequência semanal, quinzenal ou mensal, primeira ocorrência e responsável opcional; marque **Gerar automaticamente** e clique em **Salvar recorrência**. A data da ocorrência vira o prazo da demanda. Desmarque a geração automática e salve para pausar. O recurso exige backend conectado e permissão de edição do quadro; não aparece na demonstração.
- **Automatizar** configura regras de criação, mudança de status ou vencimento, com ações de notificação ou mudança de status. Há até dez regras por quadro e não há construtor geral de processos com várias etapas.
- O servidor tem um agendamento a cada minuto, alternando oito fases: filas externas, integrações, prazos, automações, backup, expiração de propostas, Push e recorrências. A rodada de prazos ocorre a cada oito minutos e verifica até 25 tarefas, continuando do ponto salvo. Quadros vazios são atravessados na mesma rodada. A fila de automações atende até cinco eventos por rodada. Os lotes podem ser menores quando regras e alertas exigem mais chamadas ao banco; não há garantia de alerta no instante do vencimento. Os limites por rodada não substituem o acompanhamento do consumo total nos painéis do Firebase e da Cloudflare.

## 4. Conferir os dados importados

| Quadro | Itens conferidos |
| --- | ---: |
| PRIMEIRO SEMESTRE 2027 | 23 |
| SEGUNDO SEMESTRE 2027 | 20 |
| COPA UNESP 2027 — SÃO VICENTE | 11 |
| INTER 2027 | 8 |
| ATAS E REUNIÕES 2027 | 4 |
| MARKETING E INSTAGRAM 2027 | 7 |
| Total | 73 |

Além desses seis quadros, há cinco quadros de diretoria e o FINANCEIRO. A segunda importação verificou os 73 existentes e criou zero itens novos.

Na mesa, abra **Configurações** para ver a conferência e baixar o relatório. Seu trabalho de revisão ainda é:

- Atribuir responsáveis e diretorias que vieram sem definição.
- Conferir os três estados originais `confirmed`, que não correspondiam aos status do sistema.
- Conferir o responsável institucional sem correspondência de conta e a diretoria original `Geral`.
- Manter ou definir os três prazos que você pediu para deixar vazios. As datas originais estão preservadas para a mesa.
- Revisar os links antigos do monday; eles não foram convertidos em links fictícios do Drive.

Campos de orçamento do arquivo original ficaram nos originais privados da mesa, não nas células compartilhadas. Não houve sincronização contínua com o monday: foi uma importação de um arquivo. Alterações posteriores no monday não aparecem automaticamente no Farol.

## 5. Conectar o Muse

A API está publicada; a execução completa no Muse ainda precisa de validação com a conta real. Confira em **Configurações → Conector Muse** se há credencial ativa; a existência de uma conexão anterior não comprova os fluxos novos de propostas e notificações.

1. Entre no Farol com a conta autorizada.
2. Abra **Configurações → Conector Muse**.
3. Escolha os quadros selecionados (fixos) ou todos os quadros acessíveis, inclusive futuros (dinâmico). O modo dinâmico acompanha as permissões atuais da sua conta.
4. Escolha consulta, propostas com confirmação ou acesso completo (execução direta e exclusão). Defina validade de 30/90 dias, 1 ano ou sem expiração. Clique em **Gerar credencial** e guarde a chave no armazenamento seguro do Muse; ela aparece apenas uma vez no Farol.
5. No Muse, peça a criação de um Custom Connector para a API abaixo e configure a autenticação Bearer pelo fluxo seguro de credenciais.

```text
OpenAPI: https://farol.aaaclp.com/api/v1/openapi.json
Autenticação: Authorization: Bearer <credencial individual>
```

O recurso de Custom Connector é documentado pela [Meta](https://www.meta.com/en-gb/help/superintelligence/1687253048996149/). A configuração concreta ainda deve ser concluída e testada na sua conta.

Em **Consulta e propostas**, o fluxo continua:

**Pedido no Muse → proposta pendente → revisão na Caixa de entrada → confirmação humana → alteração real.**

Em **Acesso completo**, o Muse executa diretamente e pode excluir dados, sem uma proposta pendente. O acesso vale para os dados operacionais dos quadros: configuração/colunas/grupos, itens, comentários, documentos, automações, modelos/recorrência, formulários públicos, anexos privados e lançamentos financeiros (estes somente pela mesa). Diretorias continuam limitadas aos quadros e demandas que sua conta pode editar; só a mesa com alcance dinâmico pode criar quadros. Históricos não são apagáveis. Gestão de usuários, criação de credenciais e aprovação de propostas continuam na sessão humana do Farol.

Itens excluídos ficam na lixeira; quadros são arquivados e podem ser restaurados pelo fluxo existente. Comentários, documentos, automações, modelos e anexos podem ser removidos, registrando o autor no histórico. Lançamentos financeiros excluídos deixam de compor listas/somas, mantendo o registro para auditoria/backup.

Peça ao Muse para atualizar/importar novamente o OpenAPI e consultar **GET /connector/permissions** antes de agir. As operações antigas de consulta e proposta continuam compatíveis. Valores de colunas na execução direta usam os mesmos validadores da interface; nas propostas, permanece o contrato Muse de campos permitidos.

Em **Revogar**, novas chamadas daquela chave são bloqueadas e propostas pendentes não podem ser aprovadas com origem revogada. A opção **Sem expiração** também depende da conta ativa, das permissões atuais e da revogação na troca de gestão. Tokens existentes não são ampliados: gere uma nova credencial e atualize-a no Muse para usar as novas opções.

Estas mudanças foram verificadas localmente; a configuração do conector e os fluxos com conta real precisam de validação após publicação.

O Instagram não tem publicação integrada no Farol. Se você usar o vínculo externo do Muse com `@aaa_clp`, mantenha-o apenas na conta da mesa, conforme a regra de acesso definida.

## 6. Habilitar anexos com Supabase

Configurado em **21/12/2026** no projeto `fkummvxlreskuluousrf`: bucket `gestao` privado, limite de 10 MB e segredos `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` publicados na Cloudflare. A variável da chave aceita o formato atual `sb_secret_...`; a chave fica somente no servidor.

Validação real do Storage com as funções de anexos do backend: upload por URL assinada, confirmação de tamanho, download por URL temporária, bloqueio da URL pública e CORS para o Farol. O arquivo de teste foi removido; os metadados do teste ficaram em memória, sem alterar quadros reais. Publicação e bloqueio da API sem login também conferidos. Um envio pela sessão de um usuário real ainda pode ser conferido pela aba Arquivos.

Para refazer a configuração em outro projeto:

1. Crie um projeto Supabase no plano gratuito, se ainda não tiver um.
2. No SQL Editor, execute o arquivo [scripts/supabase.sql](../scripts/supabase.sql).
3. Confira que o bucket `gestao` continua privado, com limite de 10 MB por arquivo. Não adicione políticas públicas ao bucket.
4. Cadastre no servidor os dois segredos, sem colocar seus valores no Git ou neste guia:

```powershell
Set-Location E:\monday
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
```

5. No Farol, faça upload de um anexo pequeno, recarregue e teste o download com um usuário autorizado. Confira que outro usuário sem acesso ao quadro não consegue obter o arquivo.

O backend verifica acesso antes de emitir URLs temporárias para anexos privados. Referências: [buckets privados do Supabase](https://supabase.com/docs/guides/storage/buckets/fundamentals) e [segredos do Worker](https://developers.cloudflare.com/workers/configuration/secrets/).

Arquivos grandes e documentos de trabalho podem continuar no Google Drive, com o link no item. A permissão do Drive é separada da permissão do Farol.

## 7. Habilitar Gmail e Google Agenda

As APIs Gmail e Google Calendar foram habilitadas no projeto `gestao-189af` e as credenciais `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` foram publicadas como segredos do Worker em **21/12/2026**. A chave de proteção das integrações existente foi preservada. O início do fluxo foi conferido quanto ao callback, aos escopos e à exigência de login; a conta já foi autorizada pelo usuário. Consultas reais ao perfil Gmail e aos eventos da Agenda retornaram sucesso em 21/12/2026, sem imprimir conteúdo pessoal. Envio de e-mail e criação de evento não foram realizados nessa conferência. O servidor pede leitura/envio de Gmail e acesso a eventos da Agenda no mesmo consentimento Google.

**Conexão confirmada:** use a Central de comunicação nas Configurações. Para conectar outra conta ou renovar a autorização, abra Configurações → Integrações → Google → Conectar/Reconectar.

Para refazer a configuração:

1. No Google Cloud do projeto, configure a tela de consentimento e um cliente OAuth do tipo aplicação Web; habilite Gmail API e Google Calendar API.
2. Cadastre exatamente este callback:

```text
https://farol.aaaclp.com/api/v1/integrations/google/callback
```

3. Se o aplicativo estiver em teste, configure as contas que podem usá-lo. A disponibilidade dos escopos depende das regras e da aprovação do Google; não trate um ambiente de teste como autorização definitiva de produção.
4. Cadastre os segredos:

```powershell
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
```

5. No Farol, abra **Configurações → Integrações → Google → Conectar** e autorize a conta.
6. Teste primeiro uma consulta; depois, um evento com horários reais e um e-mail revisado e confirmado. Entrada de tickets Gmail é uma ativação separada para um quadro de atendimento.

As credenciais OAuth são diferentes dos quatro campos públicos `VITE_FIREBASE_*`. A autorização adicional segue o fluxo de consentimento descrito pelo [Google](https://developers.google.com/identity/protocols/oauth2/web-server).

## 8. Integração GitHub, se for útil para sua operação

O repositório que guarda o código já está disponível, mas a integração interna com issues/PRs está desconectada.

Para ativá-la, crie um aplicativo OAuth GitHub com callback:

```text
https://farol.aaaclp.com/api/v1/integrations/github/callback
```

Configure `GITHUB_CLIENT_ID` e `GITHUB_CLIENT_SECRET` como segredos no Worker. Em **Configurações → Integrações**, conecte GitHub e associe um repositório a um quadro do módulo **Desenvolvimento**. Para webhook, também configure `GITHUB_WEBHOOK_SECRET` e o endpoint `/api/v1/integrations/github/webhook`, com eventos Issues e Pull requests.

Você pode deixar essa integração pendente se não usa o Farol para desenvolvimento de software.

## 9. Instalar no celular

- **Android:** abra o endereço HTTPS no navegador e toque em **Instalar aplicativo**; se necessário, use a opção do menu do navegador.
- **iPhone/iPad:** abra no Safari e use **Compartilhar → Adicionar à Tela de Início**.
- Se houver uma versão aguardando, salve o que estiver editando e toque em **Atualizar aplicativo**.

O PWA usa a mesma conta, banco e permissões do site. Precisa de internet para operar os dados. Não existe edição operacional offline nem fila de alterações para enviar depois. A instalação física e o Safari ainda precisam ser conferidos no seu aparelho.

## 10. Backup, cotas e manutenção

### Backup

- **Backup JSON do quadro:** exporta o quadro selecionado e suas coleções.
- **Exportar CSV:** exporta os itens do quadro; é útil para conferência e planilha.
- **Configurações → Dados e arquivos:** exporta um backup geral dos quadros acessíveis.
- **Backup agendado da mesa:** rotina mensal no servidor, com retenção de três cópias privadas e aviso após 35 dias sem cópia recente. A tela permite consultar e baixar os arquivos; cópias agendadas têm limite de 10 MB. Veja [backup e restauração](BACKUP-E-RESTAURACAO.md).

Guarde cópias fora do computador e do repositório, com acesso adequado. O backup da mesa pode incluir informações financeiras e originais privados da importação.

O JSON não inclui senhas, tokens OAuth ou arquivos binários. Não substitui uma cópia dos anexos nem o restabelecimento do Firebase Authentication. A restauração exige destino sem quadros e foi testada em espaço isolado no emulador; uma recuperação completa com suas contas e arquivos reais ainda precisa de ensaio.

### Cotas

Na conferência, havia **zero medições de cotas registradas**. O painel não consulta automaticamente o uso total do Firebase, Cloudflare ou Supabase. A mesa registra uso, limite e período lidos nos consoles; o alerta aparece a partir de 80% do limite informado.

Não confunda esses percentuais com monitoramento automático, bloqueio de gastos ou garantia de saldo atual. Nenhum plano pago foi ativado por esta configuração; continue acompanhando os limites nos provedores.

### Onde cada coisa fica

| Local | O que guarda/faz |
| --- | --- |
| GitHub `contatoaaaclp-design/gestao` | Código e verificações automáticas; não é o banco dos itens |
| Cloudflare Worker `gestao` | Site, API, segredos do servidor e agendamento |
| Firebase `gestao-189af` | Login, perfis, equipes, quadros, demandas, propostas e histórico |
| Supabase `fkummvxlreskuluousrf` | Anexos privados |
| Google Drive | Atas e documentos externos ligados por URL |
| Muse | Interface externa de IA que consulta a API e propõe mudanças |

A hospedagem e o agendamento do aplicativo usam exclusivamente **Cloudflare Workers**.

O fluxo GitHub publica alterações de código em **main** após os testes, pelo ambiente **production**, quando os segredos Cloudflare e as quatro variáveis públicas Firebase estão configurados. O fluxo completo de testes, deploy e criação do PR de registro foi confirmado em 21/12/2026. PRs e outras branches não publicam; pushes apenas de documentação também não iniciam deploy.

A tela **Sobre** mostra commit e data da versão. Após publicar, a CI abre um PR com o registro em STATUS; a aprovação e o merge são manuais. Para publicação manual, siga os testes e o comando com metadados em [DEPLOY.md](DEPLOY.md).

Se estiver configurando credenciais pela primeira vez ou restaurando o ambiente, use o [guia Cloudflare/Firebase](CONFIGURAR-CLOUDFLARE-FIREBASE.md). `.env.local` é configuração local; preencher um segredo ali não o configura automaticamente no Worker publicado. Segredos já publicados são administrados na Cloudflare.

## 11. Ordem sugerida para concluir a implantação

1. Entrar com a conta da mesa e ativar o acesso antes do vencimento do convite.
2. Confirmar os 73 itens e revisar os campos ainda a confirmar.
3. Ativar cada diretoria e testar os bloqueios do financeiro e da edição alheia.
4. Fazer um backup JSON inicial.
5. Instalar o PWA em um Android/iPhone real.
6. Configurar o Muse: primeiro somente leitura, depois propostas com confirmação.
7. Enviar um anexo pequeno pela aba Arquivos para conferir o fluxo na sua sessão.
8. Configurar Gmail/Agenda e, se necessário, a integração GitHub.
9. Registrar as primeiras leituras de cotas e estabelecer sua rotina de conferência.

O site e o banco já estão preparados para começar pelos passos 1–5. As integrações externas não precisam estar prontas para você usar quadros, itens, comentários, documentos e links.

## 12. Se algo parecer não funcionar

| Situação | O que conferir primeiro |
| --- | --- |
| Entrei, mas aparece acesso pendente | Conta Google correta, botão Verificar convite e validade do convite |
| Vejo exemplos, mas não os dados da empresa | Você entrou em Explorar demonstração; saia e use Entrar com Google |
| Uma área está vazia | Abra Gestão do trabalho; os dados importados não foram distribuídos entre CRM, Desenvolvimento e Atendimento |
| Não consigo editar determinada demanda | Diretoria atribuída, responsável e permissão do quadro; leitura não implica permissão de edição |
| Upload de anexo falha | Confira o limite de 10 MB, a conexão e os segredos do servidor |
| Google/GitHub pede configuração de OAuth | Login no site ou autorização do repositório não configuram essas integrações |
| Muse não consulta ou a proposta não pode ser confirmada | Escopo, quadros autorizados, validade/revogação da chave e acesso atual de seu titular |
| Ainda vejo o tema antigo no PWA | Salve seu trabalho e aceite Atualizar aplicativo quando o aviso aparecer |
| Alterei o GitHub, mas o site não mudou | Confira se a alteração entrou em main, se inclui código e se check/deploy terminaram; confira configuração e eventual aprovação do ambiente production em DEPLOY.md |
