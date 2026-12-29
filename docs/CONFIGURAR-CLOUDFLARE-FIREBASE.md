# Firebase e Cloudflare: configuração da empresa

Referência revisada em 28/12/2026 contra a configuração e o código publicados `e367967`. Segredos existentes são preservados; esta revisão não configura serviços nem altera dados.

A hospedagem, a API e o agendamento usam exclusivamente Cloudflare Workers, mantendo o plano gratuito. O banco principal é Firebase/Firestore e os arquivos ficam no Supabase privado.

## Configuração registrada

Base de infraestrutura registrada em 20–21/12/2026, sem nova leitura de contas/segredos nesta revisão. Disponibilidade e SHA público foram reconferidos em 28/12; Agenda/PDF da mesa e consultas Muse têm evidências posteriores. Consulte [VALIDACAO.md](VALIDACAO.md) para evidências e pendências.

- Firebase: projeto `gestao-189af`, aplicativo Web e Firestore `(default)` em modo nativo/Standard, região `nam5`.
- Regras e índices do repositório publicados.
- Conta de serviço `gestao-backend@gestao-189af.iam.gserviceaccount.com`, com `roles/datastore.user` para as operações de banco do backend.
- Configuração Web e segredos preenchidos no `.env.local`, ignorado pelo Git. A credencial JSON de serviço fica em `%USERPROFILE%\.config\gestao\firebase-backend.json`, fora do repositório. Não envie esse arquivo ao chat ou GitHub.
- Google habilitado e hostname `gestao.aaaclp-gestao.workers.dev` adicionado aos domínios autorizados, preservando os anteriores.
- Endereço principal: https://farol.aaaclp.com, com cron a cada minuto e segredos no Worker `gestao`. `gestao.aaaclp.com` redireciona ao Farol preservando caminho e consulta. O hostname Workers inicial foi `gestao.aaaclp-gestao.workers.dev`. HTTPS, `/app`, manifesto PWA, service worker e status da API têm verificações registradas; rotas privadas sem credencial retornam 401.
- Gravação e leitura reais com a conta de serviço foram verificadas no Firestore; o registro temporário de teste foi removido.

## Variáveis e publicação

As quatro variáveis `VITE_FIREBASE_*` são a configuração pública do aplicativo Web e entram no build do site. `FIREBASE_CLIENT_EMAIL` e `FIREBASE_PRIVATE_KEY` são segredos do servidor; `INTEGRATION_KEY` protege credenciais OAuth.

Para preparar o ambiente local, execute `npm run config:init -- gestao-189af`. O comando cria `.env.local` somente se ele ainda não existir e gera um segredo de integração sem exibi-lo. Preencha os demais valores e execute `npm run config:check`. Esse arquivo é ignorado pelo Git.

| Variável | Origem | Destino |
| --- | --- | --- |
| `VITE_FIREBASE_API_KEY` | `apiKey` da configuração do aplicativo Web Firebase | Build local e variável pública do GitHub Actions |
| `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` do mesmo aplicativo Web | Build local e variável pública do GitHub Actions |
| `VITE_FIREBASE_PROJECT_ID` | `projectId`, neste projeto `gestao-189af` | Build local e variável pública do GitHub Actions |
| `VITE_FIREBASE_APP_ID` | `appId` do mesmo aplicativo Web | Build local e variável pública do GitHub Actions |
| `FIREBASE_PROJECT_ID` | ID do projeto Firestore | `vars` em `wrangler.jsonc` |
| `APP_ORIGIN` | `https://farol.aaaclp.com`, sem barra final | `vars` em `wrangler.jsonc` |
| `FIREBASE_CLIENT_EMAIL` | `client_email` do JSON de conta de serviço | Segredo do Worker |
| `FIREBASE_PRIVATE_KEY` | `private_key` do mesmo JSON, incluindo cabeçalhos PEM | Segredo do Worker |
| `INTEGRATION_KEY` | Segredo de 32 bytes em base64url, gerado por `config:init` | Segredo do Worker para integrações OAuth |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Projeto Supabase e chave de serviço com acesso ao bucket privado | Segredos do Worker |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Cliente OAuth para Agenda/Drive; separado do login Firebase. Ver [GOOGLE.md](GOOGLE.md) | Segredos opcionais do Worker |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_WEBHOOK_SECRET` | Aplicativo OAuth e webhook GitHub | Segredos opcionais do Worker |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Configuração institucional de Web Push, até cinco aparelhos por conta | Segredos opcionais do Worker; ver [NOTIFICACOES.md](NOTIFICACOES.md) |
| `RESEND_API_KEY` | Chave restrita de envio do e-mail institucional | Segredo opcional do Worker; ver [EMAIL](EMAIL.md) |
| `EMAIL_FROM`, `EMAIL_REPLY_TO` | Remetente/resposta institucionais | Variáveis de servidor em `wrangler.jsonc` |
| `EMAIL_QUEUE` | Fila em Durable Object SQLite | Binding/migração em `wrangler.jsonc`, publicado pela CI |

Em Firebase → Configurações do projeto → Geral → Seus aplicativos, selecione o aplicativo Web para obter os quatro campos públicos. A credencial de servidor vem de Contas de serviço e deve ficar fora do repositório. No `.env.local`, a chave PEM pode ficar entre aspas duplas com `\n` entre as linhas; o backend aceita quebras reais ou escapadas. Não prefixe segredos com `VITE_`.

Em `wrangler.jsonc`, `FIREBASE_PROJECT_ID` e `APP_ORIGIN` são públicos. Use uma origem HTTPS sem barra final. Não coloque a chave privada nesse arquivo.

Para conferir e preparar os segredos locais do Worker:

```powershell
npm run config:check
npm run config:cloudflare
npx wrangler secret bulk .wrangler/deploy-secrets.json
```

O arquivo temporário de segredos está ignorado pelo Git. `config:cloudflare` exporta as credenciais Firebase, Supabase, proteção OAuth e integrações Google/GitHub preenchidas. As variáveis VAPID e `RESEND_API_KEY` não entram nessa exportação; cadastre-as separadamente com `npx wrangler secret put NOME`, conforme [NOTIFICACOES.md](NOTIFICACOES.md). O comando `secret bulk` configura o Worker remoto; ele não prepara o backend local. Para desenvolvimento, use `.dev.vars` conforme [DESENVOLVIMENTO.md](DESENVOLVIMENTO.md). A publicação usa a CI de `main`; credenciais do GitHub Actions, registro de versão e fallback manual estão em [DEPLOY.md](DEPLOY.md).

O cron é o evento `scheduled` do Worker, configurado em `wrangler.jsonc` para disparar a cada minuto. Não depende de uma rota HTTP de agendamento nem de uma variável secreta adicional.

Se a sessão Cloudflare expirar, faça `npx wrangler login`. Nenhuma chave ou token deve ser colado em mensagens ou colocado no repositório. Não ative planos pagos para executar este procedimento.

## Firebase Authentication

Em [Métodos de login](https://console.firebase.google.com/project/gestao-189af/authentication/providers), habilite Google e selecione o e-mail de suporte. Em Configurações → Domínios autorizados, confira `farol.aaaclp.com` e os hostnames de desenvolvimento necessários, sem `https://`. Não substitua a lista existente.

Após entrar uma vez no site, copie seu UID em Authentication → Usuários. Para provisionar o primeiro administrador:

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = "$env:USERPROFILE\.config\gestao\firebase-backend.json"
npx tsx scripts/admin.ts provision SEU_UID seu@email.com 'Seu nome'
```

Esse comando cria o membro administrativo no Firestore; não cria uma conta de login. Convide as demais pessoas pelo painel depois.

## Preparar banco e arquivos em um ambiente novo

Use Firebase Spark com Authentication Google e Firestore nativo; escolha a região antes de gravar dados. As regras e os índices não são publicados pelo deploy do Worker. No projeto de destino revisado, execute:

```powershell
npx firebase-tools@14.22.0 deploy --only 'firestore:rules,firestore:indexes' --project SEU_PROJECT_ID
```

No Supabase gratuito, execute o [schema de armazenamento](../scripts/supabase.sql) pelo SQL Editor. Mantenha o bucket `gestao` privado, com limite de 10 MB por arquivo e sem políticas públicas de leitura/escrita. Cadastre os dois segredos do Storage somente no backend. Upload/download usa URLs temporárias após conferir acesso ao quadro; copiar binários em restauração é procedimento separado do JSON.

## Integração GitHub opcional

Cadastre `GITHUB_CLIENT_ID` e `GITHUB_CLIENT_SECRET` no Worker, com callback `APP_ORIGIN/api/v1/integrations/github/callback`. Conecte em Configurações e associe `organização/repositório` a um quadro de desenvolvimento. Webhook opcional usa `GITHUB_WEBHOOK_SECRET`, URL `APP_ORIGIN/api/v1/integrations/github/webhook`, conteúdo JSON e eventos Issues/Pull requests. Assinaturas e entregas repetidas são verificadas pelo backend.

A sincronização lê cinco registros por lote, persiste cursor e retoma no agendador. Atualizações locais ficam em fila e prevalecem sobre leitura externa pendente; um repositório usa uma conta responsável. Código disponível não comprova credenciais ou homologação da conta atual; conferir somente se a integração for habilitada.

## O que depende de outras contas

Anexos exigem o projeto Supabase, bucket privado e `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`. Agenda/Drive seguem [GOOGLE](GOOGLE.md), com diagnóstico das seis contas; Gmail não é habilitado. GitHub depende de OAuth/webhook; Muse usa o [OpenAPI 1.4.0 e os perfis autorizados](CONECTOR-MUSE.md). E-mail Resend tem configuração própria em [EMAIL](EMAIL.md). O banco principal continua Firebase. Sem essas conexões, não considere as integrações validadas.

Depois de publicar, teste login Google, criação e persistência de um item e instalação do PWA em um celular real. O cron alterna as fases a cada minuto; acompanhe erros `scheduled_failed` nos logs e o consumo das cotas gratuitas.
