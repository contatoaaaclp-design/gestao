# Desenvolvimento do Farol

Referência revisada em 21/12/2026 a partir de `package.json`, das configurações de teste e do código. Para operar o sistema, veja o [guia de uso](GUIA-DO-GESTAO.md); para publicar, veja [DEPLOY.md](DEPLOY.md).

## Requisitos e demonstração

- Node.js **24.12.0 ou superior**; `.nvmrc` fixa `24.12.0` e a CI usa a versão principal 24.
- npm e instalação com `--legacy-peer-deps`, como na CI.
- Chromium do Playwright para testes de navegador e geração de ícones.
- Java 21 para executar os testes de regras com o emulador Firestore, como na CI.

Na raiz do repositório:

```powershell
npm ci --legacy-peer-deps
npm run dev
```

Abra `http://127.0.0.1:5173/demo`. A demonstração persiste os exemplos no navegador e funciona sem configurar Firebase ou iniciar o Worker. Integrações externas e recorrências automáticas exigem o backend conectado.

## Frontend e API locais

O frontend usa React/TypeScript com Vite. A API é um Cloudflare Worker; o comando `dev` inicia apenas o frontend.

1. Execute `npm run config:init -- SEU_PROJECT_ID` e preencha os quatro campos públicos `VITE_FIREBASE_*` em `.env.local`. O comando não altera um arquivo existente.
2. Configure Firebase, permissões e credenciais conforme [Cloudflare + Firebase](CONFIGURAR-CLOUDFLARE-FIREBASE.md). Para um ambiente separado, ajuste também `FIREBASE_PROJECT_ID` e `APP_ORIGIN` em `wrangler.jsonc`.
3. Crie `.dev.vars` na raiz para os segredos locais do Worker: `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` e os demais campos de servidor necessários, usando os nomes de [.env.example](../.env.example). `.env.local` atende ao Vite e aos scripts de configuração; os segredos do Worker local devem estar em `.dev.vars`.
4. Gere os arquivos estáticos antes de iniciar o Worker: `npm run build`. O binding `ASSETS` aponta para `dist/`.
5. Em um terminal, execute `npm run worker:dev`; em outro, `npm run dev`. Abra `http://127.0.0.1:5173/app`.

O proxy de desenvolvimento envia `/api` e `/forms` para `http://127.0.0.1:8787`. O cliente acrescenta `/api/v1` às chamadas da aplicação. Para login local, confira o hostname usado nos domínios autorizados do Firebase.

O banco usado depende do projeto configurado: iniciar o Worker local não cria um banco isolado. O frontend não conecta automaticamente ao emulador de Authentication/Firestore. Os testes de regras usam o emulador separadamente. Segredos ficam fora do Git e nunca recebem prefixo `VITE_`.

`npm run config:check` valida os campos básicos de `.env.local` e do ambiente, sem imprimir segredos; não valida `.dev.vars`, login ou conectividade. `npm run config:cloudflare` prepara um arquivo de segredos para publicação remota, conforme o guia de configuração.

## Estrutura do código

| Caminho | Responsabilidade |
| --- | --- |
| `src/App.tsx`, `src/data.tsx` | Navegação, estado, demonstração, autenticação e cliente da API |
| `src/BoardView.tsx`, `src/ItemDetail.tsx` | Visualizações dos quadros e detalhes de itens |
| `src/Marine.tsx`, `src/Finance.tsx` | Operação Marine, modelos e registros financeiros |
| `src/*Settings.tsx` | Configurações, backup, passagem de gestão, Push e módulos |
| `shared/` | Modelos, permissões e regras de domínio compartilhadas |
| `worker/index.ts` | Roteamento HTTP e entrada do agendador |
| `worker/db.ts`, `worker/auth.ts` | Acesso REST ao Firestore e autorização |
| `worker/` | Integrações, arquivos, propostas, busca/calendário, backup, passagem e recorrência |
| `scripts/` | Configuração, provisionamento, importação, restauração, versão e ícones |
| `public/` | Marca, ícones, manifesto, service worker e página de reconexão |
| `tests/`, `rules-tests/` | Testes unitários/backend e testes com emulador |
| `e2e/`, `pwa-tests/`, `a11y-tests/` | Fluxos de navegador, PWA e acessibilidade |
| `.github/workflows/ci.yml` | Verificações e deploy protegido em `main` |

O nome técnico `gestao` permanece no Worker e em recursos existentes. A marca e o domínio principal são Farol. A hospedagem, a API e o cron usam Cloudflare Workers; Firebase fornece Authentication/Firestore e Supabase guarda arquivos privados.

## Comandos de verificação

| Comando | Escopo / requisito |
| --- | --- |
| `npm test` | Testes unitários de domínio e backend com Vitest |
| `npm run build` | Metadados de versão, TypeScript sem emissão e bundle Vite em `dist/` |
| `npm run check:worker` | Dry-run de empacotamento do Worker; requer `dist/` |
| `npm run test:rules` | Regras e operações Firestore; requer emulador iniciado |
| `npm run test:e2e` | Fluxos em desktop e celular; inicia Vite na porta 5173 |
| `npm run test:a11y` | Auditoria axe nos mesmos perfis; inicia Vite na porta 5173 |
| `npm run test:pwa` | Build de produção em desktop, Android e iPhone simulados; inicia preview na porta 4173 |

Instale o navegador uma vez com `npx playwright install chromium`. Execute `npm run build` antes da suíte PWA. As suítes e2e/axe usam a porta 5173; execute-as em sequência. Seus testes de demonstração não comprovam login e integrações com contas reais. O perfil iPhone usa Chromium; a instalação e o comportamento no Safari exigem dispositivo real.

Para iniciar o emulador, executar as regras e encerrá-lo ao final:

```powershell
npx --yes firebase-tools@14.22.0 emulators:exec --project demo-gestao --only firestore 'npm run test:rules'
```

O Firestore local usa a porta 8080 em `firebase.json`. Se estiver ocupada, use uma configuração temporária com porta livre; a suíte respeita `FIRESTORE_EMULATOR_HOST`. A CI executa as suítes completas e guarda os relatórios de acessibilidade em `accessibility-results`.

`npm run preview` serve somente o frontend compilado: não inicia a API nem reproduz o roteamento do Worker. Para desenvolvimento com API, use o par Vite/Worker acima. `npm run deploy` compila e publica; o procedimento completo de release, com testes e metadados, está em [DEPLOY.md](DEPLOY.md).

## Agendamento e manutenção

O evento `scheduled` dispara a cada minuto e seleciona uma fase por `minuto UTC % 8`:

| Fase | Trabalho |
| --- | --- |
| 0 | Filas de escrita externa/GitHub e limpeza de limites expirados |
| 1 | Sincronização de conexões externas |
| 2 | Prazos, lembretes Marine e SLA |
| 3 | Até cinco eventos de automação |
| 4 | Backup mensal retomável |
| 5 | Expiração de propostas |
| 6 | Envio de Web Push |
| 7 | Geração de recorrências |

Cada fase volta a cada oito minutos, sujeita aos lotes e à continuidade por cursor. Isso não garante entrega de alertas ou criação de demandas no instante exato. Consulte os procedimentos de [backup](BACKUP-E-RESTAURACAO.md) e [notificações](NOTIFICACOES.md) e acompanhe `scheduled_failed` nos logs do Worker.

Ao alterar comportamento ou operação, atualize o guia correspondente e os limites em [STATUS.md](STATUS.md). Registre em [VALIDACAO.md](VALIDACAO.md) apenas verificações efetivamente executadas, com ambiente e pendências. A identificação da versão publicada e o registro automático de release são descritos em [DEPLOY.md](DEPLOY.md).
