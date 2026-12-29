# Desenvolvimento do Farol

Referência revisada em 28/12/2026 a partir de `package.json`, das configurações de teste e do código. Para operar o sistema, veja o [guia de uso](GUIA-DO-GESTAO.md); para publicar, veja [DEPLOY.md](DEPLOY.md).

## Requisitos e demonstração

- Node.js **24.12.0 ou superior**; `.nvmrc` fixa `24.12.0` e a CI usa a versão principal 24.
- npm e instalação com `npm ci`, como na CI; preservar o lockfile.
- Chromium do Playwright para testes de navegador e geração de ícones.
- Java 21 para executar os testes de regras com o emulador Firestore, como na CI.

Na raiz do repositório:

```powershell
npm ci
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
| 3 | Até cinco eventos de automação (incluindo transferência de e-mail à fila) |
| 4 | Backup mensal retomável |
| 5 | Expiração de propostas |
| 6 | Despertar a fila de e-mail e enviar Web Push |
| 7 | Geração de recorrências |

Cada fase volta a cada oito minutos, sujeita aos lotes e à continuidade por cursor. Isso não garante entrega de alertas ou criação de demandas no instante exato. Consulte os procedimentos de [backup](BACKUP-E-RESTAURACAO.md) e [notificações](NOTIFICACOES.md) e acompanhe `scheduled_failed` nos logs do Worker.

API do conector publicada: **1.4.0**. Busca/contexto/texto e lotes retomáveis estão em `worker/connector-productivity.ts` e `worker/batch.ts`; contrato em [CONECTOR-MUSE](CONECTOR-MUSE.md). Diagnóstico Google em `worker/integration-health.ts`; até cinco inscrições Push por conta em `worker/push.ts`. Referência de cotas: [QUOTAS](QUOTAS.md).

Ao alterar comportamento ou operação, atualize o guia correspondente e o estado em [STATUS.md](STATUS.md). Registre em [VALIDACAO.md](VALIDACAO.md) apenas verificações efetivamente executadas, com ambiente e pendências. A identificação da versão publicada e o registro automático de release são descritos em [DEPLOY.md](DEPLOY.md).

## Importação e administração de dados

Esses comandos alteram dados quando recebem `--apply`; não fazem parte de atualização documental nem do primeiro acesso. Use credenciais de destino revisadas fora do repositório e simulação antes de aplicar. Relatórios em `.migration/` podem conter dados privados e não entram no Git.

Marine: `npm run seed:marine` prepara/simula estrutura sem itens; `npm run import:marine -- 'C:\caminho\gestao-import-monday-73-itens.json'` simula o arquivo fornecido. Aplicação explícita usa `--apply --date-policy=confirm`. [Decisões e evidência da importação](MARINE-2027.md).

Importador monday: configure `MONDAY_API_TOKEN` no ambiente seguro e execute `npm run migrate:monday` para inventário/simulação. Revise `.migration/report.json`, snapshot e `.migration/mapping.json`, com `reviewed:true`, mapeamentos `users`, `statuses` e `boards`. Cada quadro define módulo `work`, `crm`, `dev` ou `service` e membros autorizados; `skip:true` exclui da importação. Quadros importados são privados. Só depois use `npm run migrate:monday -- --apply`; `--files` inclui anexos com Supabase configurado. Checkpoint permite retomar sem duplicar, e `--refresh` atualiza explicitamente a partir de novo inventário. Confira contagens/amostras e `.migration/migration-result.json` antes de encerrar a origem.

Workdocs, automações, permissões complexas e integrações não são portados automaticamente. Fórmulas/espelhos/tipos sem correspondência ficam como texto e no snapshot para revisão. Subtarefas: um nível; anexos acima de 10 MB e colunas além do limite são relatados sem excluir a origem.

Dependabot verifica npm e Actions semanalmente, segunda às 09h em São Paulo, até cinco PRs por ecossistema. Vite/plugin React e transporte de artefatos são agrupados; não há merge automático. Revisar compatibilidade/changelog e CI no commit antes de mesclar. O histórico de decisões técnicas está em [REGISTROS](historico/REGISTROS-ATE-2026-12-28.md).

Não há script de lint Markdown ou verificador de links no `package.json`. Em revisão documental, conferir destinos/âncoras internos e diff sem mudanças de código. `tests/release.test.ts` testa o registro em STATUS usando uma pasta temporária; se a suíte for executada, não precisa acrescentar release ao arquivo real. A CI de PR executa a suíte completa mesmo em documentação; push exclusivamente documental não publica.
