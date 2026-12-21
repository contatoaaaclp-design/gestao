# Farol

**[Guia de uso e pendências](docs/GUIA-DO-GESTAO.md)** — primeiro acesso, quadros, permissões, Muse, anexos, Agenda, PWA, backup e manutenção; inclui a situação de produção conferida em 20/12/2026.

A marca agora é **Farol**, com a logo do farol e a arte colorida no PWA. A navegação e a identidade roxa continuam preservadas. Acesse https://farol.aaaclp.com/app. A estrutura e os dados importados continuam preservados. [Registro da configuração funcional](docs/MARINE-2027.md).

Sistema interno em português para projetos, CRM, desenvolvimento e atendimento. Interface própria inspirada nos fluxos do monday, com Firebase, arquivos privados no Supabase e API para um conector personalizado do aplicativo Muse.

![Prévia do Farol](docs/preview.png)

## Executar localmente

Recomendado: **Node.js 24.12 ou superior** (compatível com o Firebase SDK instalado).

```powershell
npm ci --legacy-peer-deps
npm run dev
```

Abra `http://127.0.0.1:5173` para a página pública ou `/demo` para experimentar. A demonstração usa dados de exemplo e salva alterações **somente neste navegador**; não faz chamadas ao banco nem simula conexões externas como se estivessem ativas.

```powershell
npm test                    # testes de domínio, permissões, propostas e documentos
npm run build               # TypeScript e build de produção
npm run check:worker        # empacotamento Cloudflare sem publicar
npx playwright install chromium
npx playwright test         # fluxos reais em desktop e celular
npm run test:pwa            # PWA sobre o build de produção (execute build antes)
npx firebase-tools@14.22.0 emulators:exec --project demo-gestao --only firestore 'npm run test:rules'
```

## Instalar no celular como PWA

O Farol continua sendo um site e pode ser instalado pelo navegador, com ícone próprio e abertura em janela de aplicativo. A versão de produção contém manifesto, ícones para Android/iPhone, service worker e página de reconexão em pt-BR.

- **Android:** abra o site publicado em HTTPS e toque em **Instalar aplicativo**. Se o navegador não oferecer o instalador automaticamente, use **Instalar aplicativo** ou **Adicionar à tela inicial** no menu do navegador.
- **iPhone/iPad:** abra no Safari, toque em **Compartilhar → Adicionar à Tela de Início → Adicionar**. O botão no site mostra essas instruções.
- A pessoa entra normalmente com sua conta autorizada. Instalar o PWA não cria outra conta nem substitui o login.
- Sem conexão, novas navegações mostram uma página de reconexão. Quadros, anexos, integrações e operações no servidor precisam de internet. Não há edição operacional offline nem fila de alterações de usuário sem conexão.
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

Para **Vercel**, siga [Configurar Firebase e Vercel](docs/CONFIGURAR-VERCEL-FIREBASE.md), com todas as variáveis e o agendamento protegido. `npm run config:init -- SEU_PROJECT_ID` prepara `.env.local` sem sobrescrever valores existentes; `npm run config:check` verifica campos ausentes sem imprimir segredos.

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

Depois do primeiro endereço definitivo, atualize `APP_ORIGIN`, os domínios autorizados no Firebase e os callbacks OAuth. Os arquivos de produção ficam em `dist/`; o Worker atende `/api/*` e `/forms/*`. A hospedagem escolhida é Cloudflare conforme a prioridade de custo zero; não há publicação automática na Vercel.

Não há contratação de planos pagos. As cotas dos provedores continuam se aplicando. Confira o uso nos consoles Firebase, Supabase e Cloudflare. Erros de cota aparecem no aplicativo; alertas de orçamento não são limites rígidos de gasto. Este projeto não ativa Firebase Blaze.

## Gmail, Agenda e GitHub

Os adaptadores estão implementados; o teste com suas contas depende da configuração abaixo.

- Google OAuth: cadastre `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`. Callback: `APP_ORIGIN/api/v1/integrations/google/callback`. Autorize os escopos de Gmail leitura/envio e Calendar Events. A disponibilidade depende da configuração e aprovação do aplicativo no Google. Cada pessoa conecta sua própria conta.
- GitHub OAuth: cadastre `GITHUB_CLIENT_ID` e `GITHUB_CLIENT_SECRET`. Callback: `APP_ORIGIN/api/v1/integrations/github/callback`. Em Configurações, conecte a conta e associe `organização/repositório` a um quadro de desenvolvimento.
- GitHub webhook opcional: cadastre `GITHUB_WEBHOOK_SECRET`; no repositório, configure `APP_ORIGIN/api/v1/integrations/github/webhook`, conteúdo JSON e eventos **Issues** e **Pull requests**. Assinaturas são verificadas e entregas repetidas são deduplicadas.
- A sincronização GitHub lê cinco registros por lote, guarda o cursor e continua no agendador. Atualizações locais de título, descrição e estado são colocadas em uma fila. Uma escrita pendente local tem prioridade sobre uma leitura externa. Um repositório fica associado a uma conta responsável.
- Em **Central de comunicação**, consulte mensagens recentes, crie eventos e revise e-mails antes de confirmar o envio.
- Em **Entrada de tickets pelo Gmail**, escolha o quadro. Mensagens da caixa de entrada recebidas **após ativar** a conexão viram tickets; a importação percorre páginas e usa IDs estáveis para evitar duplicação. O conteúdo não é publicado como HTML.

## Conectar o aplicativo Muse

Não é necessário contratar a Meta Model API. Usa-se o recurso **Custom Connector** do aplicativo Muse, sujeito à disponibilidade e aos limites da sua conta.

1. Acesse Configurações → Conector Muse. Selecione quadros e escolha somente leitura ou leitura com propostas.
2. Gere uma credencial individual (validade de 30 dias). Ela aparece apenas uma vez; o servidor guarda seu resumo SHA-256. É possível revogá-la imediatamente.
3. Copie a instrução disponível na interface e peça ao Muse para configurar o conector usando `APP_ORIGIN/api/v1/openapi.json`. Cadastre a credencial no armazenamento seguro do Muse, como Bearer token.
4. Teste primeiro uma listagem de quadros de teste. O conector suporta listagem paginada, consulta de itens e propostas de criação, atualização e comentário.
5. Confirme ou rejeite as propostas na caixa de entrada do Farol. O Muse não recebe endpoints para excluir dados, alterar permissões ou enviar e-mail. Uma credencial revogada impede a aprovação de propostas ainda pendentes.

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

Financeiro (item 7): registro exclusivo da mesa com entradas/saídas em centavos, saldo, totais do mês, filtros e CSV; comprovantes por link HTTPS. Lançamentos integram backup e restauração. O conector continua exigindo autorização explícita do quadro.

Deploy (item 8): CI publica apenas pushes em main depois das suítes, pelo ambiente production e segredos Cloudflare. Sobre mostra commit/data da publicação (ou build local identificado); publicação concluída gera registro de STATUS em PR. [Configuração institucional e comandos manuais](docs/DEPLOY.md).

Busca global (item 9): consulta paginada no servidor por nomes, descrições e notas de todos os quadros permitidos, inclusive arquivo histórico e lançamentos financeiros para a mesa. A demonstração preserva a busca local.

Calendário consolidado (item 10): entrada Calendário reúne prazos e reuniões dos quadros ativos acessíveis, com filtro de diretoria e consulta paginada no servidor. Datas sem definição continuam ausentes.

Recorrência (item 11): os modelos reutilizáveis permitem geração semanal, quinzenal ou mensal, com início, responsável opcional e pausa. O cron gera ocorrências com ID estável e avança o modelo na mesma gravação, sem duplicar em repetição do job.

Módulos (item 12): produção mostra Gestão do trabalho por padrão. Administradores ativam CRM, desenvolvimento ou atendimento em Configurações → Módulos, sem apagar código/dados. Demonstração conserva os quatro módulos até configuração local.

Acessibilidade (item 13): `npm run test:a11y` verifica 12 telas em desktop/celular com axe e bloqueia violações críticas na CI. Relatórios completos ficam em artefatos; [escopo e conferência manual](docs/ACESSIBILIDADE.md).

Dependências (item 14): Dependabot verifica npm e GitHub Actions semanalmente, segunda às 09h em São Paulo, com até cinco PRs abertos por ecossistema. Atualizações exigem revisão e a CI; não há merge automático.
