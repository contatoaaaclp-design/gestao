# Verificação da versão inicial

Atualização visual: identidade original roxa, página inicial, navegação e ícones PWA restaurados por solicitação do usuário. Os 22 testes de navegador e 12 testes PWA passaram; três combinações não aplicáveis foram ignoradas. Dados importados e permissões permanecem preservados.

## Adaptação Marine 2027 — 20/12/2026

- 45 testes de domínio/backend, 11 de Firestore/emulador (incluindo restauração em destino isolado vazio), 22 de navegador e 12 PWA aprovados; três combinações PWA não aplicáveis ignoradas.
- Testes de Marine cobrem financeiro inacessível para diretoria, edição por atribuição, credencial somente leitura, propostas pendentes com antes/depois, revogação e encaminhamento sem data presumida.
- HTTPS de produção conferido em desktop e celular: manifesto/service worker ativos, paleta correta, sem erros de execução. A instalação física e login das seis contas ainda precisam dos titulares.
- Importação real: 23 + 20 + 11 + 8 + 4 + 7 = 73 itens verificados. Segunda execução criou zero itens, verificou os 73 existentes e manteve `match: true` nos seis quadros.
- Três prazos 01/03/2027 removidos das demandas por confirmação do usuário e preservados nos originais da mesa. Campos financeiros da origem não foram copiados para células compartilhadas.
- Regras e código Marine publicados em Cloudflare/Firebase. Muse real, Google OAuth, Supabase e cotas automáticas têm pendências explícitas em [MARINE-2027.md](MARINE-2027.md).

## Histórico da base

Executada em 20/12/2026, sem credenciais ou dados reais da empresa.

- **29 testes de domínio e backend aprovados:** fórmulas, CSV, dependências, permissões, propostas do Muse, fila de automações, documentos colaborativos, horários de SLA e assinatura de webhooks.
- **10 testes no emulador Firestore aprovados:** isolamento por usuário/equipe, suspensão, metadados de anexos, bloqueio de escritas diretas e de acesso a segredos. Inclui gravação via REST, tipos de dados, consulta aninhada, agregação e precondições de concorrência.
- **18 testes e2e aprovados:** nove fluxos executados em desktop e em viewport de celular. Incluem criação/edição, persistência, arquivamento/restauração, relações/espelhamento, documentos, CSV e navegação pelos produtos.
- Compilação TypeScript/Vite aprovada e empacotamento do Worker validado sem publicação.
- Worker local: status e OpenAPI retornam corretamente; consulta privada sem credencial retorna HTTP 401.
- Auditoria npm do projeto sem vulnerabilidades conhecidas na instalação validada.

As últimas alterações visuais de apresentação das datas foram verificadas novamente nos dois tamanhos de tela.

## PWA — atualização de 20/12/2026

- 12 testes de produção aprovados em perfis Chromium de desktop, Android e iPhone: manifesto, dimensões de ícones, registro do service worker, instalação por clique, instruções Safari, reconexão e ausência de dados privados no cache.
- Três combinações de teste não se aplicam ao dispositivo: instalador automático no iPhone e instruções exclusivas de Safari nos outros dois perfis.
- Os 29 testes de domínio/backend e os 18 fluxos do site também passaram após a alteração. O empacotamento Cloudflare foi validado com os novos arquivos públicos.
- Instalação efetiva na tela inicial e comportamento no Safari precisam de confirmação em dispositivos reais após a publicação HTTPS.

Na entrega inicial, a publicação e as conexões reais ainda estavam pendentes. O progresso da configuração de produção está registrado abaixo. Testes locais e de emulador não comprovam fluxos com provedores reais.

## Configuração Firebase/Cloudflare — 20/12/2026

- 33 testes de domínio/backend aprovados, incluindo quatro testes da entrada alternativa Vercel: preservação de rota, ausência de segredo no status, autorização do cron e resposta JSON para rotas inexistentes.
- TypeScript/Vite e os 12 testes PWA passaram com a configuração pública real do aplicativo Firebase; três combinações de dispositivo continuam não aplicáveis.
- Regras e índices publicados em `gestao-189af`; Google habilitado e domínio Workers autorizado.
- Autenticação, gravação, leitura e remoção de registro temporário verificadas com a conta de serviço de produção.
- Cloudflare recebeu o deploy e o cron. HTTPS verificado: `/` e `/app` retornam HTML 200, manifesto e service worker retornam os tipos esperados, `/api/v1/status` retorna JSON 200, quadros sem credencial retornam 401 e formulário inexistente retorna JSON 404. O primeiro administrador, login e operação completa pela interface ainda precisam de confirmação.
- Supabase, Gmail/Agenda, GitHub e Muse continuam sem validação real. Nenhuma compra ou ativação de plano pago foi realizada.
