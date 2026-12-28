# Farol

**[Guia de uso e pendências](docs/GUIA-DO-GESTAO.md)** — primeiro acesso, quadros, permissões, Muse, anexos, Agenda, PWA, backup e manutenção. Revisado em 21/12/2026; as conferências de produção têm suas próprias datas.

A marca agora é **Farol**, com a logo do farol e a arte colorida no PWA. A navegação e a identidade roxa continuam preservadas. Acesse https://farol.aaaclp.com/app. A estrutura e os dados importados continuam preservados. [Registro da configuração funcional](docs/MARINE-2027.md).

Sistema interno em português para projetos, CRM, desenvolvimento e atendimento. Interface própria inspirada nos fluxos do monday, com Firebase, arquivos privados no Supabase e API para um conector personalizado do aplicativo Muse.

![Prévia do Farol](docs/preview.png)

## Documentação

| Documento | Conteúdo |
| --- | --- |
| [API e produtividade](docs/MELHORIAS-API-PRODUTIVIDADE-2026-12-28.md) | Lotes com prévia, Muse 1.4, saúde Google, horários, PDF, visualizações e Push por aparelho |
| [Melhorias das diretorias](docs/MELHORIAS-DIRETORIAS-2026-12-26.md) | API de propostas, feed, contagens, Agenda por diretoria e validação por fase |
| [Guia do Farol](docs/GUIA-DO-GESTAO.md) | Uso diário, primeiro acesso e pendências operacionais |
| [Desenvolvimento](docs/DESENVOLVIMENTO.md) | Estrutura do código, frontend/API locais e comandos de verificação |
| [Configuração Cloudflare + Firebase](docs/CONFIGURAR-CLOUDFLARE-FIREBASE.md) | Variáveis, segredos, banco e autenticação |
| [Deploy](docs/DEPLOY.md) | CI, publicação manual e identificação da versão |
| [Status](docs/STATUS.md) e [validação](docs/VALIDACAO.md) | Recursos, limites, histórico de verificações e pendências reais |
| [Marine 2027](docs/MARINE-2027.md) | Importação e permissões da operação AAACLP |
| [Backup e restauração](docs/BACKUP-E-RESTAURACAO.md) | Cópias agendadas, retenção e recuperação |
| [Consumo e cotas](docs/QUOTAS.md) | Atualização da caixa de entrada, economia de leituras e limites gratuitos |
| [Troca de gestão](docs/TROCA-DE-GESTAO.md) | Passagem administrativa e arquivo anual |
| [Notificações](docs/NOTIFICACOES.md) | Propostas, prazos e Web Push |
| [Acessibilidade](docs/ACESSIBILIDADE.md) | Auditoria automática e conferência manual |

## Executar localmente

Recomendado: **Node.js 24.12 ou superior** (compatível com o Firebase SDK instalado).

```powershell
npm ci --legacy-peer-deps
npm run dev
```

Abra `http://127.0.0.1:5173` para a página pública ou `/demo` para experimentar. A demonstração usa dados de exemplo e salva alterações **somente neste navegador**; não faz chamadas ao banco nem simula conexões externas como se estivessem ativas.

Para usar `/app` com Firebase e API, configure o ambiente e inicie também `npm run worker:dev` em outro terminal. O Vite encaminha `/api` e `/forms` para `http://127.0.0.1:8787`. Veja [desenvolvimento local](docs/DESENVOLVIMENTO.md) para configurar `.dev.vars` e as contas usadas pelo backend.

```powershell
npm test                    # testes de domínio, permissões, propostas e documentos
npm run build               # TypeScript e build de produção
npm run check:worker        # empacotamento Cloudflare sem publicar
npx playwright install chromium
npx playwright test         # fluxos reais em desktop e celular
npm run test:a11y           # auditoria axe em desktop e celular
npm run test:pwa            # PWA sobre o build de produção (execute build antes)
npx firebase-tools@14.22.0 emulators:exec --project demo-gestao --only firestore 'npm run test:rules'
```

## Instalar no celular como PWA

O Farol continua sendo um site e pode ser instalado pelo navegador, com ícone próprio e abertura em janela de aplicativo. A versão de produção contém manifesto, ícones para Android/iPhone, service worker e página de reconexão em pt-BR.

- **Android:** abra o site publicado em HTTPS e toque em **Instalar aplicativo**. Se o navegador não oferecer o instalador automaticamente, use **Instalar aplicativo** ou **Adicionar à tela inicial** no menu do navegador.
- **iPhone/iPad:** abra no Safari, toque em **Compartilhar → Adicionar à Tela de Início → Adicionar**. O botão no site mostra essas instruções.
- A pessoa entra normalmente com sua conta autorizada. Instalar o PWA não cria outra conta nem substitui o login.
- Sem conexão, novas navegações mostram uma página de reconexão. Em uma sessão já aberta, quadros salvos localmente podem ser consultados em leitura, com indicação do horário da cópia. Anexos, integrações e operações no servidor precisam de internet. Não há edição operacional offline nem fila de alterações de usuário sem conexão.
- O service worker guarda **somente arquivos públicos de instalação**: ícones, manifesto e página de reconexão. Não guarda HTML da conta, respostas de API, formulários, dados Firebase ou anexos. O login segue o comportamento existente do Firebase Authentication.
- Atualizações não recarregam uma sessão aberta automaticamente. Quando houver uma versão aguardando, o aplicativo pede para salvar o trabalho antes de **Atualizar aplicativo**.

Para testar localmente a instalação e o comportamento offline:

```powershell
npm run build
npm run preview
# Abra http://127.0.0.1:4173; localhost é aceito como contexto seguro para testes.
```

O servidor `npm run dev` mantém o service worker desativado para não interferir no desenvolvimento. Para instalar pelo celular a partir de um endereço de rede comum, publique o site em **HTTPS**. A validação automatizada usa Chromium com perfis de desktop, Android e iPhone; a confirmação final no Safari e a instalação na tela inicial precisam de um dispositivo real.

Os ícones usam a arte colorida em `public/brand/pwa-artwork.png`; a marca do site usa `public/brand/farol-original.jpg`. Para regenerá-los, use `node scripts/generate-icons.mjs` após instalar o Chromium do Playwright.

## Conectar Firebase e Supabase

Configuração da empresa em **Cloudflare + Firebase**: [guia de configuração](docs/CONFIGURAR-CLOUDFLARE-FIREBASE.md).

`npm run config:init -- SEU_PROJECT_ID` prepara `.env.local` sem sobrescrever valores existentes; `npm run config:check` verifica campos ausentes sem imprimir segredos. Consulte as variáveis e o agendamento no [guia Cloudflare + Firebase](docs/CONFIGURAR-CLOUDFLARE-FIREBASE.md).

1. Crie um projeto **Firebase Spark**, um aplicativo Web e um banco **Cloud Firestore em modo nativo**. Escolha a localização antes de gravar dados. Ative Google em Authentication e adicione os domínios do aplicativo à lista de domínios autorizados.
2. Copie `.env.example` para `.env.local` e preencha os quatro campos públicos do aplicativo Web Firebase. Nunca coloque uma chave de serviço em variáveis `VITE_`.
3. Publique `firestore.rules` e `firestore.indexes.json` usando o console ou a CLI Firebase:

```powershell
npx firebase-tools deploy --only 'firestore:rules,firestore:indexes' --project SEU_PROJECT_ID
```

4. No Supabase gratuito, execute [scripts/supabase.sql](scripts/supabase.sql). O bucket `gestao` deve continuar privado e sem políticas públicas de leitura/escrita. O backend fornece URLs temporárias após verificar o acesso no Firebase.
5. Em `wrangler.jsonc`, preencha `FIREBASE_PROJECT_ID` e `APP_ORIGIN` com o projeto real e a origem HTTPS da aplicação, sem barra final.
6. Configure os segredos do Worker com `npx wrangler secret put NOME`. Para desenvolvimento, use `.dev.vars` (ignorado pelo Git):

| Segredo                     | Conteúdo                                                          |
| --------------------------- | ----------------------------------------------------------------- |
| `FIREBASE_CLIENT_EMAIL`     | E-mail da conta de serviço com acesso ao Firestore                |
| `FIREBASE_PRIVATE_KEY`      | Chave privada PEM dessa conta, incluindo cabeçalhos               |
| `SUPABASE_URL`              | URL do projeto Supabase                                           |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave de serviço do Supabase, exclusivamente no backend           |
| `INTEGRATION_KEY`           | 32 bytes aleatórios em base64url, para proteger credenciais OAuth |

Gere `INTEGRATION_KEY` localmente com `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"` e cadastre o resultado diretamente como segredo. Não o adicione ao Git nem compartilhe em chat.

7. Entre uma vez com Google no aplicativo. Em Authentication → Usuários, copie o UID da sua conta. Para criar o primeiro administrador, mantenha o JSON da conta de serviço **fora do repositório**:

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = 'C:\caminho-fora-do-repositorio\firebase-admin.json'
npx tsx scripts/admin.ts provision SEU_UID seu@email.com 'Seu nome'
```

Recarregue o aplicativo. Os próximos membros recebem convites pelo painel e usam **Verificar convite** após entrar com Google. O convite vale sete dias; não é enviado e-mail automaticamente. Equipes e permissões são gerenciadas no painel. Administradores acessam todos os quadros; membros acessam quadros da empresa, convites individuais e quadros atribuídos às suas equipes. Alterações passam pelo backend; o cliente não escreve diretamente no Firestore.

## Publicar no Cloudflare

O fluxo principal é a CI protegida de `main`, após todas as verificações e com segredos/configuração institucionais. Configure o ambiente `production` conforme [DEPLOY.md](docs/DEPLOY.md). Se a conta atual não permitir o deploy automático, siga o comando manual com commit/data e o checklist pré/pós-deploy desse documento.

Depois do primeiro endereço definitivo, atualize `APP_ORIGIN`, os domínios autorizados no Firebase e os callbacks OAuth. Os arquivos de produção ficam em `dist/`; o Worker atende `/api/*` e `/forms/*`. A hospedagem e o agendamento usam exclusivamente Cloudflare Workers, conforme a prioridade de custo zero.

Não há contratação de planos pagos. As cotas dos provedores continuam se aplicando. Confira o uso nos consoles Firebase, Supabase e Cloudflare. Erros de cota aparecem no aplicativo; alertas de orçamento não são limites rígidos de gasto. Este projeto não ativa Firebase Blaze.

## Google Agenda, Drive e GitHub

Os adaptadores estão implementados; o teste com suas contas depende da configuração abaixo.

- Google OAuth: integração gratuita de Agenda e Drive, por conta, com `calendar.events` e `drive.file`, sem permissões Gmail. Credenciais, consentimento em produção, callback, segredos e validação das seis contas: [docs/GOOGLE.md](docs/GOOGLE.md). Preserve a chave de integração já existente.
- GitHub OAuth: cadastre `GITHUB_CLIENT_ID` e `GITHUB_CLIENT_SECRET`. Callback: `APP_ORIGIN/api/v1/integrations/github/callback`. Em Configurações, conecte a conta e associe `organização/repositório` a um quadro de desenvolvimento.
- GitHub webhook opcional: cadastre `GITHUB_WEBHOOK_SECRET`; no repositório, configure `APP_ORIGIN/api/v1/integrations/github/webhook`, conteúdo JSON e eventos **Issues** e **Pull requests**. Assinaturas são verificadas e entregas repetidas são deduplicadas.
- A sincronização GitHub lê cinco registros por lote, guarda o cursor e continua no agendador. Atualizações locais de título, descrição e estado são colocadas em uma fila. Uma escrita pendente local tem prioridade sobre uma leitura externa. Um repositório fica associado a uma conta responsável.
- Agenda e Drive são operados pelas ações do item. Gmail e importação de tickets por Gmail não estão habilitados nesta conexão; as rotas antigas são recusadas. E-mails transacionais usam o serviço Resend configurado separadamente.

## Conectar o aplicativo Muse

Não é necessário contratar a Meta Model API. Usa-se o recurso **Custom Connector** do aplicativo Muse, sujeito à disponibilidade e aos limites da sua conta.

1. Em Configurações → Conector Muse, escolha **quadros selecionados** (escopo fixo) ou **todos os quadros acessíveis, inclusive futuros** (escopo dinâmico, limitado à conta).
2. Escolha **Somente consulta**, **Consulta e propostas com confirmação** ou **Acesso completo: execução direta e exclusão**. No último modo, alterações operacionais executam sem confirmação na caixa de entrada, respeitando mesa/diretoria e quadros somente leitura. Só a mesa com escopo dinâmico cria quadros.
3. Escolha validade de **30 dias, 90 dias, 1 ano ou sem expiração**. A chave aparece uma vez; o servidor guarda apenas o resumo. Revogação, suspensão, mudança de papel/permissões e troca de gestão continuam efetivas.
4. Copie a instrução e configure `APP_ORIGIN/api/v1/openapi.json` no Muse com autenticação Bearer. Atualize a documentação do conector no Muse para descobrir as novas operações. Comece consultando `/connector/permissions` e siga os cursores de paginação.
5. Em modo propostas, confirme/rejeite na caixa de entrada. Em execução direta, use as rotas de quadros, itens, comentários, documentos, automações, modelos/recorrência, formulários, anexos e Financeiro (somente mesa). Itens excluídos vão à lixeira; quadros são arquivados. Lançamentos excluídos ficam fora das listas/somas e preservados na auditoria. Históricos são somente leitura; credenciais e aprovação de propostas continuam exigindo sessão humana.

Credenciais existentes conservam seus escopos e validade; não são ampliadas automaticamente. Gere uma nova credencial com as opções desejadas e substitua a chave no Muse. As rotas antigas de propostas permanecem compatíveis. Nenhum plano pago foi adicionado.

A autenticação, a conexão e a execução reais no Muse precisam ser verificadas na sua conta; compilar a API não comprova essa conexão.

## Migrar do monday

O importador lê a API oficial, sem modificar a origem. O padrão é inventário/simulação, nunca gravação no Firebase.

```powershell
# Configure MONDAY_API_TOKEN no ambiente usando seu mecanismo seguro de segredos.
npm run migrate:monday
```

Revise `.migration/report.json` e o snapshot. Eles contêm dados reais e URLs de anexos e estão ignorados pelo Git. Crie `.migration/mapping.json`:

```json
{
  "reviewed": true,
  "users": { "ID_USUARIO_MONDAY": "UID_FIREBASE" },
  "statuses": { "Done": "Concluído", "Working on it": "Em andamento" },
  "boards": {
    "ID_QUADRO_MONDAY": { "module": "work", "memberIds": ["UID_FIREBASE"] }
  }
}
```

Os módulos possíveis são `work`, `crm`, `dev`, `service`. Use `skip: true` para excluir um quadro da importação. Os quadros importados são privados; especifique membros autorizados. Sem lista explícita, apenas usuários mapeados da lista de assinantes são incluídos, além do acesso administrativo normal.

```powershell
npm run migrate:monday -- --apply
# Com Supabase configurado no ambiente, para incluir anexos:
npm run migrate:monday -- --apply --files
```

O checkpoint permite retomar sem duplicar itens, comentários ou arquivos. Itens já importados não são sobrescritos; `--refresh` é uma atualização explícita a partir de um novo inventário e deve ser usada antes da troca definitiva. Execute uma reconciliação das contagens e amostras antes de encerrar a origem. Pendências ficam em `.migration/migration-result.json`.

Limitações explícitas: documentos Workdocs, automações, permissões complexas e integrações não são portados automaticamente. Fórmulas, espelhamentos e tipos sem correspondência são preservados como texto no quadro e com o valor original no snapshot; precisam de revisão. Subtarefas suportam um nível. Anexos acima de 10 MB e colunas além do limite da versão são relatados, sem exclusão da origem.

## Backup e operação

Configurações → Dados e arquivos exporta todas as páginas das coleções dos quadros acessíveis. O JSON inclui membros, equipes, quadros e metadados; **não inclui os arquivos binários nem segredos OAuth**. Faça a cópia dos arquivos do bucket separadamente. O formato inclui `version: 1`.

```powershell
npx tsx scripts/restore.ts backup.json --apply
```

A restauração só aceita um banco sem quadros para impedir sobrescrita acidental. As contas Firebase Authentication e os arquivos precisam ser restabelecidos separadamente; reconecte Google, GitHub e Muse.

O cron dispara a cada minuto, alternando filas externas, integrações, inspeção de prazos e automações. A rodada de prazos ocorre a cada oito minutos e percorre até 25 itens, atravessando quadros vazios na mesma rodada. Um cursor por documento permite continuar após exclusões sem pular os itens seguintes. As regras de prazo são carregadas uma vez por quadro e lote. A fila de automações processa até cinco eventos por rodada. Ambos os lotes param de iniciar novos itens quando se esgota a margem de chamadas REST, reservando espaço para concluir as regras do item atual. Isso controla chamadas por execução; não mede nem garante a cota diária gratuita de todo o aplicativo. **Não há garantia de alerta no instante do vencimento**. Os gatilhos são gravados atomicamente junto com a tarefa e têm novas tentativas e histórico de falhas. Logs não incluem tokens; erros aparecem nos logs do Worker. Automações internas suportam três gatilhos e duas ações, com até dez regras por quadro e sem encadeamento recursivo. Se duas regras disputarem o status, a primeira processada vence; edições posteriores ao gatilho são preservadas.

Veja [docs/STATUS.md](docs/STATUS.md) para o inventário de recursos, limites e verificações pendentes. O software não declara paridade integral com todo o catálogo monday Enterprise.

## Continuidade e operação — itens 4 a 14

Backup mensal pelo cron existente, com três cópias privadas e download pela mesa em Configurações → Dados e arquivos. Inclui propostas e permissões; sem senhas/tokens. Aviso após 35 dias. Veja [backup e restauração](docs/BACKUP-E-RESTAURACAO.md) para limites gratuitos, arquivos binários/Auth e recuperação em projeto vazio. Implementação publicada; validação com contas reais pendente.

Troca de gestão (item 5): checklist administrativo retomável em Configurações, com backup, revogação de tokens, suspensão preservando registros, convites, arquivo em leitura e clonagem anual opcional de itens em aberto. [Procedimento institucional](docs/TROCA-DE-GESTAO.md). Validação real pendente.

Notificações (item 6): propostas avisam revisores, expiram em sete dias e registram rejeição; todos os quadros Marine têm lembretes em D−3/D/D+1. Web Push opcional em Configurações, mediante chaves institucionais; [configuração e limites](docs/NOTIFICACOES.md).

Reatribuição entre diretorias: em quadros compartilhados, a origem usa **Propor transferência** nos detalhes do item ou envia uma proposta Muse `update` com apenas `payload: { department: "Produtos" }` (substitua pelo destino). O destino confirma ou recusa na caixa em até sete dias; até confirmar, a demanda e o evento permanecem na origem. A decisão avisa quem propôs. A mesa também pode confirmar, recusar e reatribuir diretamente. Propostas com outros campos não habilitam edição de demandas alheias. A diretoria explícita prevalece sobre o responsável antigo para permissões e Agenda; Atas e Financeiro continuam na mesa.

Financeiro (item 7): registro exclusivo da mesa com entradas/saídas em centavos, saldo, totais do mês, filtros e CSV; comprovantes por link HTTPS. Lançamentos integram backup e restauração. O conector continua exigindo autorização explícita do quadro.

Deploy (item 8): CI publica apenas pushes em main depois das suítes, pelo ambiente production e segredos Cloudflare. Sobre mostra commit/data da publicação (ou build local identificado); publicação concluída gera registro de STATUS em PR. [Configuração institucional e comandos manuais](docs/DEPLOY.md).

Busca global (item 9): consulta paginada no servidor por nomes, descrições e notas de todos os quadros permitidos, inclusive arquivo histórico e lançamentos financeiros para a mesa. A demonstração preserva a busca local.

Calendário consolidado (item 10): entrada Calendário reúne prazos e reuniões dos quadros ativos acessíveis, com filtro de diretoria e consulta paginada no servidor. Datas sem definição continuam ausentes.

Recorrência (item 11): os modelos reutilizáveis permitem geração semanal, quinzenal ou mensal, com início, responsável opcional e pausa. O cron gera ocorrências com ID estável e avança o modelo na mesma gravação, sem duplicar em repetição do job.

Módulos (item 12): produção mostra Gestão do trabalho por padrão. Administradores ativam CRM, desenvolvimento ou atendimento em Configurações → Módulos, sem apagar código/dados. Demonstração conserva os quatro módulos até configuração local.

Acessibilidade (item 13): `npm run test:a11y` verifica 12 telas em desktop/celular com axe e bloqueia violações críticas na CI. Relatórios completos ficam em artefatos; [escopo e conferência manual](docs/ACESSIBILIDADE.md).

Dependências (item 14): Dependabot verifica npm e GitHub Actions semanalmente, segunda às 09h em São Paulo, com até cinco PRs abertos por ecossistema. Atualizações exigem revisão e a CI; não há merge automático.


## Formulários configuráveis — 22/12/2026

Implementado localmente: editor de campos extras e mapeamento de colunas, ordem, ajuda, obrigatoriedade, grupo, confirmação, abertura/encerramento, e-mail válido opcional, link revogável/regenerável, contagem e CSV de respostas. Cada envio guarda respostas e rótulos no item. Anexo de até 10 MB é enviado pelo servidor ao bucket privado; download continua exigindo acesso ao quadro. Honeypot, limite por IP (independente de regeneração do link), 50.000 caracteres e limite de 11 MB no corpo protegem a coleta sem serviços pagos. Um anexo por resposta.

Arquivos principais: `shared/forms.ts`, `shared/model.ts`, `worker/forms.ts`, `worker/index.ts`, `src/PublicFormSettings.tsx`, `src/BoardView.tsx`, `src/ItemDetail.tsx`, `tests/forms.test.ts`, `e2e/public-form.spec.ts`.

Verificação local do item 1: 90 testes unitários, 12 de regras Firestore em emulador isolado na porta 18089, 32 e2e existentes mais 2 do formulário (desktop/celular), 36 de acessibilidade e 12 PWA aprovados (3 cenários PWA ignorados conforme perfil); build aprovado. O e2e usa handlers reais com banco e transporte Supabase simulados; não comprova infraestrutura remota. A primeira execução axe perdeu o servidor compartilhado; repetição isolada aprovou 36/36. A porta 8080 não atendia ao emulador; usada instância na 18089.

Pendente com contas institucionais reais: mesa e Produtos configurarem e enviarem o formulário; comprovar upload/download privado no Supabase, bloqueio de Eventos e demais diretorias sem acesso, exportação, limites por IP e encerramento. Sem publicação ou validação em produção nesta execução.


## Colunas de categoria — 22/12/2026

No quadro, **Adicionar coluna** oferece Seleção, Etiquetas e Moeda (R$), dentro do limite de 40 colunas. Informe as opções iniciais, uma por linha. Na tabela, **Opções** permite editar nome/cor e excluir com confirmação da contagem de itens e modelos afetados. Etiquetas também permitem criação rápida. Os valores são editáveis na tabela e no detalhe; **Filtros** oferece seleção/etiqueta e agrupamento por seleção na tabela e Kanban. Moeda mostra BRL em pt-BR, total da coluna e soma por grupo, com cálculo em centavos. Totais refletem os itens carregados e os filtros ativos. O livro Financeiro continua separado e restrito à mesa.

CSV guarda seleção pelo nome, etiquetas como string de lista JSON e moeda como número decimal; a importação também aceita moeda brasileira (`R$ 1.234,56`). Busca global inclui os novos valores. Modelos, recorrência e backups preservam os tipos. O conector Muse aceita esses IDs em `payload.values`, valida as opções do quadro autorizado e mantém o fluxo de propostas; o OpenAPI foi ampliado sem remover os campos existentes.

Os 97 testes unitários, 13 de regras, 36 e2e, 36 de acessibilidade e 12 PWA passaram (3 PWA ignorados por perfil), além de build e empacotamento dry-run do Worker. As alterações anteriores do workspace foram preservadas. Sem publicação nesta execução; validações com contas institucionais reais constam em `docs/VALIDACAO.md`.
