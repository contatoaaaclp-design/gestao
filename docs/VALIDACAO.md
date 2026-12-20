# Verificação da versão inicial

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

Ainda dependem das contas e credenciais da empresa: publicação, login real, envio/recebimento Google, sincronização GitHub, upload Supabase, conector no aplicativo Muse, migração do monday e restauração completa em ambiente de homologação. Testes locais e de emulador não comprovam esses fluxos de produção.
