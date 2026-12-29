# Deploy reproduzível

Revisado em 28/12/2026 contra `.github/workflows/ci.yml`. Versão atual e contrato da API: [STATUS](STATUS.md) e [CONECTOR-MUSE](CONECTOR-MUSE.md). Este procedimento não autoriza um deploy manual nesta revisão documental.

O job `check` roda unitários, build, dry-run Worker, regras Firestore com emulador, e2e, acessibilidade axe e PWA. Só após todos passarem, um push em `main` pode entrar no job `deploy`, vinculado ao ambiente GitHub `production`. PRs e branches diferentes não publicam. O frontend publicado é exatamente o artefato `dist` testado, não uma reconstrução posterior. Deploys são serializados e não são cancelados no meio.

Os dois downloads usam o ID imutável retornado pelo upload de `verified-dist`, propagado pelo output do job `check`, e a API do repositório autenticada com `github.token`/`actions: read`. Isso evita a descoberta por nome pelo serviço interno que retornou “Artifact not found” após um upload concluído em 27/12/2026. O download mantém a validação padrão de digest e o job `check` ainda compara o diretório baixado com o build original antes de liberar publicação. Cada download pode repetir uma vez após cinco segundos; o segundo é obrigatório, com o mesmo ID e token, sem fallback de artefato.

## Preparação institucional (manual)

Configurar também as quatro variáveis públicas do repositório `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID` e `VITE_FIREBASE_APP_ID`. O job check as usa no build; o deploy recusa publicação se estiverem ausentes. São a configuração pública do SDK Firebase, não a conta de serviço. A CI não lê o .env.local da máquina do desenvolvedor.

Enquanto os dois segredos Cloudflare do repositório e as quatro variáveis públicas estiverem ausentes, a CI executa as verificações e omite o job de publicação com um aviso. Isso permite usar o fallback manual sem uma falsa execução de deploy ou publicar um bundle sem Firebase. Após cadastrar a configuração institucional, pushes em main passam a habilitar o job protegido automaticamente.

PRs exclusivamente documentais também executam o job check para atender à proteção de branch. Pushes apenas de documentação não iniciam outra publicação, evitando ciclo ao mesclar o registro de STATUS.

Após o cadastro das credenciais e a permissão de criação de PRs, o fluxo atual foi novamente comprovado no [pipeline 52421701046](https://github.com/contatoaaaclp-design/gestao/actions/runs/52421701046), que publicou `e367967` após check verde em 28/12/2026. A opção fica em **Settings → Actions → General → Workflow permissions → Allow GitHub Actions to create and approve pull requests**. A branch de registro inclui o número da tentativa para não conflitar ao repetir a execução. O workflow apenas cria o PR; não aprova nem mescla PRs automaticamente.

1. No repositório institucional, proteger `main` exigindo revisão e o job de testes. Criar ambiente `production`, restringir a `main` e configurar aprovadores da mesa quando essa proteção estiver disponível no plano atual. O código não cria proteções do GitHub automaticamente.
2. Definir os segredos `CLOUDFLARE_API_TOKEN` (limitado a publicar o Worker da conta) e `CLOUDFLARE_ACCOUNT_ID` no repositório/ambiente. Manter os segredos de runtime Firebase, Supabase e VAPID diretamente no Worker, nunca em Git ou no bundle VITE. Usar a conta institucional, com plano gratuito.
3. Permitir que GitHub Actions crie PRs para o registro de publicação. Após o deploy bem-sucedido, a CI acrescenta um registro a STATUS, guarda o artefato `published-status` e abre PR `release-record/…` com descrição curta (commit e execução), sem inserir o diário inteiro no corpo. O script ainda usa uma frase genérica de validação pendente: consultar a situação por funcionalidade em [VALIDACAO](VALIDACAO.md). Revisar/mesclar esse PR: alterações exclusivamente documentais não disparam outro deploy. Se a política atual impedir o PR, recuperar STATUS do artefato e versionar manualmente; o deploy já ocorreu e não deve ser repetido apenas para atualizar documentação.

O horário público de `Sobre` é fornecido por `/api/v1/version`, com o commit e a data UTC passados no comando de deploy. Em desenvolvimento há fallback para a data do build, explicitamente identificada. A data de conclusão do deploy é registrada em STATUS pelo job após sucesso. Isso não declara validação funcional com contas reais.

## Comando exato de publicação manual

Em checkout limpo do commit aprovado, com Node 24.12 ou superior, Java 21 para o emulador, configuração pública Firebase disponível para o build e os segredos Cloudflare no ambiente seguro:

```powershell
npm ci
npm test
npm run build
npm run check:worker
npx --yes firebase-tools@14.22.0 emulators:exec --project demo-gestao --only firestore "npm run test:rules"
npx playwright install chromium
npm run test:e2e
npm run test:a11y
npm run test:pwa
$farolCommit = git rev-parse HEAD
$farolDate = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
npx wrangler deploy --var "RELEASE_COMMIT:$farolCommit" --var "RELEASE_DATE:$farolDate"
```

O último comando só deve ser executado depois de todos os anteriores terminarem com sucesso. Se a porta padrão do emulador estiver ocupada, usar uma configuração local temporária com porta livre; a suíte respeita FIRESTORE_EMULATOR_HOST. O Worker não publica regras Firebase: publicar regras/índices separadamente no projeto institucional revisado antes de habilitar recursos que dependem deles.

## Conferir antes/depois

Antes: conferir `git status`, commit aprovado, todos os testes, conta/domínio institucional, rotas em wrangler.jsonc, bucket privado, regras/índices, segredos e cotas gratuitas. Guardar backup recente fora da infraestrutura de produção. Não misturar alterações locais não revisadas na publicação.

Depois: comparar commit e data na tela Sobre com `dist/version.json`; conferir `/api/v1/status`, `/api/v1/openapi.json` (contrato atual 1.4.0) e rotas Muse com token de homologação, mesa e cinco diretorias reais; verificar Financeiro/backups restritos, PWA e cron. Registrar resultados reais em VALIDACAO.md. Para registrar deploy manual, definir RELEASE_COMMIT como SHA completo e RELEASE_DATE como data UTC confirmada, executar `node scripts/release.mjs record`, revisar STATUS e versionar.

Se precisar voltar: selecionar o commit anterior comprovadamente funcional, executar o mesmo pipeline e publicar somente após checks. Restauração de dados é procedimento separado; deploy antigo não desfaz alterações em Firestore. Publicação manual e posterior publicação automática realizadas em 21/12/2026. Cloudflare e Firebase foram acessados pela conta institucional; as credenciais de deploy e a criação de PRs no GitHub foram confirmadas. Restrições de branch e aprovadores do ambiente devem ser conferidos por administrador.
