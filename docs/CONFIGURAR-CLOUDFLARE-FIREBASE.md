# Firebase e Cloudflare: configuração da empresa

A hospedagem escolhida é Cloudflare Workers, mantendo o plano gratuito. Vercel foi vinculada e tem uma entrada alternativa no código, mas não é o destino da publicação: a equipe está no Hobby e o usuário optou por manter custo zero.

## Preparado

- Firebase: projeto `gestao-189af`, aplicativo Web e Firestore `(default)` em modo nativo/Standard, região `nam5`.
- Regras e índices do repositório publicados.
- Conta de serviço `gestao-backend@gestao-189af.iam.gserviceaccount.com`, com `roles/datastore.user` para as operações de banco do backend.
- Configuração Web e segredos preenchidos no `.env.local`, ignorado pelo Git. A credencial JSON de serviço fica em `%USERPROFILE%\.config\gestao\firebase-backend.json`, fora do repositório. Não envie esse arquivo ao chat ou GitHub.
- Google habilitado e hostname `gestao.aaaclp-gestao.workers.dev` adicionado aos domínios autorizados, preservando os anteriores.
- Site publicado em https://gestao.aaaclp-gestao.workers.dev, com cron a cada minuto e segredos no Worker. HTTPS, `/app`, manifesto PWA, service worker e status da API verificados; rotas privadas sem credencial retornam 401.
- Gravação e leitura reais com a conta de serviço foram verificadas no Firestore; o registro temporário de teste foi removido.

## Variáveis e publicação

As quatro variáveis `VITE_FIREBASE_*` são a configuração pública do aplicativo Web e entram no build do site. `FIREBASE_CLIENT_EMAIL` e `FIREBASE_PRIVATE_KEY` são segredos do servidor; `INTEGRATION_KEY` protege credenciais OAuth. Detalhes de origem de cada variável estão no [guia de variáveis](CONFIGURAR-VERCEL-FIREBASE.md#2-variáveis).

Em `wrangler.jsonc`, `FIREBASE_PROJECT_ID` e `APP_ORIGIN` são públicos. Use uma origem HTTPS sem barra final. Não coloque a chave privada nesse arquivo.

Para uma nova publicação a partir da configuração local:

```powershell
npm run config:check
npm run build
npm run config:cloudflare
npx wrangler deploy --secrets-file .wrangler/deploy-secrets.json
```

O arquivo temporário de segredos está ignorado pelo Git. `config:cloudflare` exporta somente as variáveis de servidor usadas pelo Worker; não exporta tokens de sessão da Vercel. O deploy envia os segredos junto da versão, sem publicá-los nos arquivos do site.

Se a sessão Cloudflare expirar, faça `npx wrangler login`. Nenhuma chave ou token deve ser colado em mensagens ou colocado no repositório. Não ative planos pagos para executar este procedimento.

## Firebase Authentication

Em [Métodos de login](https://console.firebase.google.com/project/gestao-189af/authentication/providers), habilite Google e selecione o e-mail de suporte. Em Configurações → Domínios autorizados, inclua o hostname do Worker, sem `https://`. Não substitua a lista existente.

Após entrar uma vez no site, copie seu UID em Authentication → Usuários. Para provisionar o primeiro administrador:

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = "$env:USERPROFILE\.config\gestao\firebase-backend.json"
npx tsx scripts/admin.ts provision SEU_UID seu@email.com 'Seu nome'
```

Esse comando cria o membro administrativo no Firestore; não cria uma conta de login. Convide as demais pessoas pelo painel depois.

## O que depende de outras contas

Anexos exigem o projeto Supabase, bucket privado e `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`. Gmail, Agenda, GitHub e Muse precisam da configuração descrita no README. O banco principal continua Firebase. Sem essas conexões, não considere as integrações validadas.

Depois de publicar, teste login Google, criação e persistência de um item e instalação do PWA em um celular real. O cron alterna as fases a cada minuto; acompanhe erros `scheduled_failed` nos logs e o consumo das cotas gratuitas.
