# Configurar Firebase e Vercel

O projeto tem uma entrada para Vercel em `api/index.ts` e rotas em `vercel.json`. Cloudflare continua como alternativa. Nenhum plano pago é contratado por estes arquivos.

Para uso empresarial, escolha um plano Vercel que permita uso comercial. O Hobby é para uso pessoal não comercial. O processamento agendado deste projeto precisa de execuções a cada minuto, exigindo Pro ou superior. Não o reduza para uma vez por dia: as quatro fases dependem da rotação por minuto. Confira os [termos](https://vercel.com/legal/terms) e os [limites de cron](https://vercel.com/docs/cron-jobs/usage-and-pricing). A publicação atual usa Cloudflare; o cron Vercel não está ativado no arquivo padrão.

## 1. Firebase

Abra o [projeto gestao-189af](https://console.firebase.google.com/project/gestao-189af/overview). O ID foi informado pelo usuário; o acesso ainda precisa ser confirmado na conta.

1. Em **Configurações do projeto → Geral → Seus aplicativos**, registre um aplicativo **Web** (`</>`), se ainda não existir. Não é necessário ativar Firebase Hosting.
2. Na configuração do SDK, encontre `apiKey`, `authDomain`, `projectId` e `appId`. Esses dados são a configuração pública do aplicativo web.
3. Em **Authentication → Método de login**, habilite **Google** e escolha o e-mail de suporte.
4. Em **Firestore Database**, crie o banco `(default)`, em modo nativo/edição Standard, com regras de produção. Escolha a localização antes de gravar dados. Não use Realtime Database nem MongoDB para este projeto.
5. Publique as regras e índices incluídos no repositório:

```powershell
npx --yes firebase-tools@14.22.0 login
npx --yes firebase-tools@14.22.0 deploy --only 'firestore:rules,firestore:indexes' --project gestao-189af
```

As regras bloqueiam gravações diretas pelo navegador. As gravações passam pela API autenticada. Não troque as regras por acesso público.

6. Em **Configurações do projeto → Contas de serviço**, obtenha uma credencial de serviço com acesso ao Firestore. Guarde o JSON em uma pasta privada **fora de `E:\monday`**. O backend usa os campos `client_email` e `private_key`. Não envie o JSON pelo chat nem ao GitHub.

Referências: [aplicativo web](https://firebase.google.com/docs/web/setup), [Firestore](https://firebase.google.com/docs/firestore/quickstart), [credenciais no servidor](https://firebase.google.com/docs/admin/setup).

## 2. Variáveis

```powershell
npm run config:init -- gestao-189af
```

O comando cria `.env.local` apenas se ainda não existir e gera dois segredos aleatórios sem exibi-los. Abra esse arquivo no editor e preencha os campos vazios. Ele está ignorado pelo Git; `.env.example` é somente um modelo público.

Na **Vercel → projeto → Settings → Environment Variables**, cadastre as variáveis para **Production**. Use **Secret** para os segredos. Para Preview, prefira um projeto Firebase separado e outros segredos; não forneça credenciais de produção a builds de branches não confiáveis.

| Variável | Valor / origem | Tipo na Vercel |
| --- | --- | --- |
| `VITE_FIREBASE_API_KEY` | `apiKey` do aplicativo Web Firebase | Config |
| `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` do aplicativo Web Firebase | Config |
| `VITE_FIREBASE_PROJECT_ID` | `gestao-189af` | Config |
| `VITE_FIREBASE_APP_ID` | `appId` do aplicativo Web Firebase | Config |
| `FIREBASE_PROJECT_ID` | `gestao-189af` | Config |
| `FIREBASE_CLIENT_EMAIL` | `client_email` do JSON de serviço | Secret |
| `FIREBASE_PRIVATE_KEY` | `private_key` do JSON de serviço | Secret |
| `APP_ORIGIN` | Origem definitiva, como `https://seu-projeto.vercel.app`, sem barra final | Config |
| `CRON_SECRET` | Valor aleatório criado em `.env.local` | Secret |
| `INTEGRATION_KEY` | Valor aleatório criado em `.env.local`; necessário para OAuth | Secret |

Na Vercel, cole os valores sem aspas externas. Em `FIREBASE_PRIVATE_KEY`, cole a chave incluindo `-----BEGIN PRIVATE KEY-----` e `-----END PRIVATE KEY-----`, não o JSON inteiro. O código aceita quebras de linha reais ou `\n`.

No `.env.local`, a chave pode ficar em uma linha entre aspas duplas, com `\n` entre as linhas PEM. Nunca acrescente `VITE_` aos segredos do servidor: esse prefixo publica o valor no navegador.

```powershell
npm run config:check
```

Essa verificação lista campos ausentes e problemas de formato sem imprimir valores. Não comprova acesso remoto.

## 3. Vercel

Projeto informado: `prj_1KDJt3lArChgnf5GrnYDd1KjZewF`. Esse é o identificador, não o endereço público. Abra o projeto da equipe correta no painel.

1. Em **Settings → Git**, conecte `contatoaaaclp-design/gestao`, branch `main`.
2. Use a raiz do repositório, framework **Vite** e Node.js **24.x**. `vercel.json` define instalação `npm ci --legacy-peer-deps`, build `npm run build` e saída `dist`.
3. Em **Settings → Domains**, copie o domínio definitivo e preencha a origem HTTPS em `APP_ORIGIN`.
4. Salve as variáveis e faça **Redeploy**. Alterar `VITE_` exige novo build. O cron também usa o `CRON_SECRET` do deployment ativo.

Se migrar a hospedagem para um plano comercial Vercel compatível, acrescente ao objeto de `vercel.json` e publique novamente:

```json
"crons": [{ "path": "/api/cron", "schedule": "* * * * *" }]
```

Sem esse agendamento, as filas e automações em segundo plano não são processadas na Vercel. Desative o cron Cloudflare antes de usar outro agendador contra o mesmo banco.

Pelo terminal, a alternativa é:

```powershell
npx --yes vercel@latest login
npx --yes vercel@latest link
# Selecione a equipe e o projeto EXISTENTE correspondentes ao ID acima.
npx --yes vercel@latest deploy --prod
```

Não crie outro projeto se ele já existe. `.vercel/` está ignorado pelo Git. `npm run deploy` continua sendo o comando **Cloudflare**; para Vercel, use o painel ou a CLI acima.

As rotas `/api/*` e `/forms/*` passam pela função; `/app` recebe o site. O cron usa `GET /api/cron`, recebe `Authorization: Bearer CRON_SECRET` da Vercel e aguarda o processamento. Sem o segredo correto, retorna 401. O cron é de produção; não execute também um cron Cloudflare contra o mesmo banco.

Referências: [funções Node](https://vercel.com/docs/functions/runtimes/node-js), [variáveis](https://vercel.com/docs/environment-variables), [proteção do cron](https://vercel.com/docs/cron-jobs/manage-cron-jobs).

## 4. Domínio e primeiro administrador

No Firebase, em **Authentication → Configurações → Domínios autorizados**, adicione o hostname definitivo, como `seu-projeto.vercel.app`, sem `https://` ou caminho. Para testes locais, adicione `localhost` e/ou `127.0.0.1` conforme a URL usada. Projetos recentes não incluem localhost automaticamente.

1. Abra `https://SEU_DOMINIO/app` e entre com Google uma vez. O acesso pendente é esperado antes de provisionar o primeiro administrador.
2. Em **Firebase Authentication → Usuários**, copie seu UID.
3. No PowerShell, aponte para o JSON guardado fora do repositório:

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = 'C:\caminho-privado\credencial-firebase.json'
npx tsx scripts/admin.ts provision SEU_UID seu@email.com 'Seu nome'
```

Recarregue o site e convide os membros pelo painel.

## 5. Anexos e integrações

O banco é Firebase; os anexos desta implementação usam **Supabase privado**. Sem Supabase, login e quadros podem funcionar; anexos exigem configurar o bucket.

| Variável | Quando configurar |
| --- | --- |
| `SUPABASE_URL` | Criar projeto Supabase e executar `scripts/supabase.sql` |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave de serviço Supabase, tipo Secret, somente no servidor |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Gmail e Agenda; configuração separada do login Google Firebase |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Sincronização GitHub |
| `GITHUB_WEBHOOK_SECRET` | Webhook GitHub opcional |

Callbacks: `APP_ORIGIN/api/v1/integrations/google/callback` e `APP_ORIGIN/api/v1/integrations/github/callback`. Configure APIs, escopos e consentimento nas respectivas contas. Para Muse, gere o token no painel após publicar; não existe chave Meta obrigatória nas variáveis desta implementação. Detalhes no README.

## 6. Conferir

- `/api/v1/status` retorna JSON. `configured: true` confirma apenas que o ID foi preenchido.
- `/app` abre diretamente e após atualizar a página.
- Faça login, crie quadro e item, recarregue e confira a persistência.
- Em Cron Jobs/Logs, confira execuções e eventuais erros `scheduled_failed`. HTTP 200 do cron não comprova sucesso de todos os serviços externos.
- Teste upload após configurar Supabase.
- Android: **Instalar aplicativo**. iPhone: Safari → Compartilhar → Adicionar à Tela de Início.

Contas reais, permissões, publicação e instalação em aparelho ainda precisam ser verificadas após preencher a configuração.
