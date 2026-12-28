# Google: Agenda e Drive no plano gratuito

## Evolução de 28/12/2026

A implementação descrita em [API e produtividade](MELHORIAS-API-PRODUTIVIDADE-2026-12-28.md) acrescenta horários explícitos no fuso do aparelho, link de retorno nos eventos, PDF/TXT de atas, consulta administrativa das seis contas e acompanhamento paginado das pendências por quadro. Sem horários, o prazo continua sendo dia inteiro. PDF é arquivo privado no Drive, sem habilitar Google Docs ou escopos adicionais. Estes recursos dependem da publicação desta entrega; as evidências históricas abaixo se referem às versões anteriores.

## Branding do OAuth — Farol

Em Google Auth Platform → Branding, usar:

| Campo | Valor |
| --- | --- |
| Nome do app | **Farol** (substituir o nome técnico do projeto exibido no consentimento) |
| Página inicial | `https://farol.aaaclp.com` |
| Política de privacidade | `https://farol.aaaclp.com/privacidade` |
| E-mail do desenvolvedor / contato | `contato.aaaclp@gmail.com` |

A política é uma página HTML pública e estática, disponível sem login e sem carregar Firebase/Firestore ou JavaScript. Usa o logo institucional já existente e não consome leituras Firestore. Links em tela de entrada e Configurações apontam para ela. Salvar os campos de branding no console Google é uma ação manual; publicar a página não altera automaticamente o nome exibido no consentimento nem conclui a verificação OAuth.

## Configuração manual institucional

Situação conferida em 23/12/2026: o Worker já contém os nomes `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `INTEGRATION_KEY` (nenhum valor foi consultado). O guia anterior registra o projeto `gestao-189af` e Calendar API. Reaproveite esse projeto/cliente quando corresponderem à configuração institucional; não é necessário recriar credenciais por padrão. Ativação de Drive API, estado atual do consentimento, correspondência da credencial e billing não foram consultados no console Google nesta entrega.

Não é necessário contratar Google Workspace, ativar billing ou mudar o plano do Farol. Use um projeto Google Cloud sem conta de faturamento vinculada. Se o console exigir cobrança para continuar, interrompa e informe a mesa. Calendar e Drive usam as cotas gratuitas e o espaço disponível em cada conta; o app não contrata armazenamento.

1. Na conta institucional, abra o [Google Cloud Console](https://console.cloud.google.com/), selecione/crie um projeto gratuito e ative **Google Calendar API** e **Google Drive API** em APIs e serviços → Biblioteca. Não ative Gmail, People, Docs, Sheets ou Forms.
2. Configure Google Auth Platform → Branding/Audience como **External**. Preencha nome Farol, contato institucional, domínio `aaaclp.com` e os links institucionais exigidos pelo console. Confira que os links de política de privacidade descrevem o uso de Agenda/Drive e a exclusão de credenciais ao desconectar.
3. Em Data Access, selecione `openid`, `email`, `https://www.googleapis.com/auth/calendar.events` e `https://www.googleapis.com/auth/drive.file`. O login Firebase existente é separado; conectar uma integração não altera o login.
4. Em Audience, publique o OAuth como **In production**, mesmo se o uso pessoal das seis contas ainda estiver sem verificação completa. Em **Testing**, refresh tokens destes escopos expiram após sete dias. Publicar não equivale a concluir verificação e não elimina outras causas de revogação. O aviso de **app não verificado** pode aparecer na primeira autorização. O limite de 100 usuários para autorizações não verificadas comporta as seis contas conhecidas; respeite as políticas e os bloqueios do Google, sem prometer que todas as contas poderão ignorar o aviso. Verificação será necessária se o console/políticas exigirem ou se o público crescer.
5. Crie um cliente OAuth **Web application**. Origem autorizada: `https://farol.aaaclp.com`. Redirect URI exata: `https://farol.aaaclp.com/api/v1/integrations/google/callback`. Não use o callback Firebase neste cliente. O domínio antigo redireciona ao Farol.
6. Cadastre `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` nos segredos do Worker `gestao`, no dashboard Cloudflare ou por `npx wrangler secret put NOME_DO_SEGREDO`. Não cole valores no chat, em issue, documentação, comando com argumento literal, arquivo versionado ou variável `VITE_`.
7. Confira o segredo **já existente** `INTEGRATION_KEY`: 32 bytes aleatórios em base64url, usado por `jose`/AES-GCM. Não substitua uma chave existente: GitHub e conexões anteriores também dependem dela. Se ainda não existir, gere-a em um gerenciador seguro e cadastre-a diretamente como segredo. As credenciais Firebase de backend já utilizadas pelo Worker continuam necessárias.

Referências oficiais: [OAuth e expiração em Testing](https://developers.google.com/identity/protocols/oauth2), [audience, aviso e limites](https://support.google.com/cloud/answer/15549945), [políticas OAuth e uso pessoal](https://developers.google.com/identity/protocols/oauth2/policies), [drive.file](https://developers.google.com/workspace/drive/api/guides/api-specific-auth).

## Decisão institucional de 27/12/2026 — Agenda

Esta decisão substitui a regra anterior de Agenda dos quadros compartilhados. **Não altera a propriedade do Drive.**

- Quadros compartilhados: a pessoa atribuída determina a diretoria; sem pessoa, usa-se a diretoria explicitamente responsável pelo item. Sem ambas, usa-se a mesa. Atribuição à mesa prevalece sobre uma diretoria antiga registrada no item.
- Quadros de diretoria usam sua Agenda institucional. Atas e Financeiro permanecem na Agenda da mesa, mesmo quando alguém de outra diretoria é atribuído.
- Diretoria sem conexão válida, sem escopo de Agenda ou precisando reconectar usa a Agenda da mesa. O item exibe destino pretendido, destino real e motivo do fallback. Se as duas conexões estiverem indisponíveis, o item mostra erro e orientação para reconectar.
- Mudança de atribuição migra o evento. O vínculo anterior é persistido e precisa ser removido antes de criar o novo. Se a remoção falhar, a migração para com erro visível; não se cria cópia para acompanhamento da mesa.
- Confirmar proposta com prazo agora autoriza o envio automático, com tentativa imediata quando Google está configurado. Falha externa não desfaz a demanda já aprovada. O estado de Agenda vem separado no retorno da confirmação.
- Itens antigos podem ser escolhidos em lotes de até 20 (`POST /boards/{boardId}/google/calendar/batch`, com `itemIds`). O lote persiste intenções; o scanner existente processa o envio. A implantação não varre o banco de produção para enviar itens antigos.
- Mudanças de título, descrição, prazo, status e atribuição sincronizam o vínculo. Concluir, arquivar, excluir ou retirar a data remove o evento; reabrir reserva outro ID. Remover manualmente da Agenda desliga o vínculo.
- Falhas temporárias usam backoff, até cinco tentativas, com próxima tentativa elegível visível. Falhas que exigem reconexão/ação humana não entram em loop. No fallback para a mesa, a conexão da diretoria é reavaliada no máximo a cada 15 minutos, na passagem do scanner pelo item.
- Precondições e reserva por item bloqueiam sincronizações concorrentes. IDs determinísticos e migração persistida permitem retomar após resposta perdida. Se a conta anterior foi revogada e não puder remover seu evento, o item fica bloqueado com erro explícito, sem criar outra cópia.

O app não conecta contas sozinho. Homologação real ainda precisa conferir as contas institucionais. Os testes usam Google simulado para troca de diretoria, fallback, refresh revogado, falha de exclusão, resposta perdida, concorrência e retomada.

## Operação das seis contas

Em Configurações → Integrações, cada conta conecta o seu próprio Google. O backend confere o e-mail verificado recebido do Google com o membro ativo do Farol; escolher outra conta recusa e revoga a autorização recém-recebida. A primeira conexão solicita consentimento e acesso offline. Estado OAuth de dez minutos, uso único e PKCE protegem o retorno. Tokens cifrados ficam em `integrations`, acessível somente pelo backend; a tela recebe apenas estado, conta e datas por serviço.

Para o Drive, quadros de diretoria usam somente a conta institucional daquela diretoria, conforme `departmentAccounts` no código. Para o Drive, quadros gerais, privados da mesa, Financeiro, atas, ofícios e regulamento usam somente `contato.aaaclp@gmail.com`. Ser administrador não permite exportar um quadro de diretoria para o Drive da mesa. Não há criação de permissões Drive, convites ou compartilhamento automático com outras diretorias. Se uma pasta for compartilhada manualmente, seus arquivos poderão herdar esse compartilhamento: a mesa deve conferir as permissões do destino.

Nos detalhes de um item salvo:

- **Enviar à Agenda** cria um evento de dia inteiro na Agenda principal da conta responsável, usando o prazo salvo, sem presumir horário. A ação explícita também autoriza atualizar o vínculo quando título, descrição ou prazo mudar e excluir o evento se o item for excluído/arquivado ou perder o prazo. **Remover da Agenda** exclui e desliga o vínculo. Reuniões gerais e eventos confirmados podem usar esta ação em itens dos quadros da mesa. Datas de múltiplos dias continuam descritas no item; esta versão usa o prazo do item como um dia, sem inferir intervalos. Propostas confirmadas com prazo são enviadas automaticamente conforme a decisão acima; itens antigos sem vínculo dependem de envio explícito ou lote.
- **Salvar arquivo no Drive** recebe arquivo de até 10 MB e salva em **Farol**, pasta privada criada pelo aplicativo no Drive da conta responsável. O ID, nome e link ficam no item. O upload privado Supabase anterior continua disponível separadamente na aba Arquivos. Nenhuma pasta externa/existente pode ser escolhida por ID ou URL.
- **Exportar ata ao Drive**, exclusiva da mesa em quadro de atas, abre confirmação com a gestão de destino (2026/2027). Somente após marcar a confirmação e confirmar exportação o app cria/grava em **Farol / Gestão AAAA**. O documento é um `.txt` UTF-8 com o título e texto salvos da ata; não altera as pastas institucionais preexistentes nem cria documento nativo Google Docs. Uma nova exportação confirmada pode criar nova versão documental; repetir a mesma tentativa não duplica o arquivo.

O vínculo de Agenda permanece no item com ID determinístico. O scanner de prazos existente verifica somente vínculos alterados, usando o item já lido; itens sem vínculo não acrescentam consultas ou chamadas. Não existe polling novo, varredura nova de contas ou criação automática de eventos para itens não autorizados. As leituras de credencial/membro e gravações de estado necessárias ocorrem apenas nas ações explícitas ou quando um vínculo mudou no scanner. O `drive.file` limita acesso aos arquivos disponibilizados/criados pelo app, sem acesso geral ao Drive.

Arquivos e pastas usam IDs pré-gerados pelo Google e reservados transacionalmente antes da criação. Retries da mesma operação reutilizam esses IDs; resposta perdida ou redeploy não criam cópia. [Referência de IDs e conflitos 409](https://developers.google.com/workspace/drive/api/guides/create-file). O app não apaga arquivos do Drive ao desconectar.

Falha permanente de refresh (`invalid_grant`) ou resposta 401 marca **reconexão necessária** e interrompe novas tentativas. Falha de sincronização fica no item: falhas temporárias têm backoff limitado; problemas de conexão exigem reconexão e tentativa manual. Falhas temporárias não descartam o refresh token. Desconectar revoga no Google e apaga a credencial local; se o Google estiver indisponível, a tela pede nova tentativa e não declara revogação concluída. Uma conexão antiga deve ser reconectada para conceder os dois novos escopos. Gmail, Contatos, Sheets, Docs e Forms não são habilitados por este fluxo; os comandos antigos de Gmail/agenda avulsa são recusados com orientação para os itens.

## Checklist com contas reais, após configuração

- Mesa: conectar, conferir a conta mostrada e os estados separados de Agenda/Drive; conferir consentimento restrito, sem Gmail/Drive completo.
- Tentar escolher outra conta no OAuth: deve recusar e não trocar a conexão.
- Em item de teste da mesa com prazo conhecido, criar evento, repetir a ação e conferir que existe somente um evento de dia inteiro. Alterar prazo/título, aguardar o scanner existente, conferir atualização e excluir/arquivar o item, conferindo remoção. Usar dados descartáveis.
- Anexar um arquivo de teste, conferir pasta Farol, ID/link, conta proprietária e ausência de permissões concedidas a outras diretorias.
- Exportar ata de teste: cancelar não grava nada; confirmar mostra a gestão escolhida e cria `.txt` somente na pasta Farol / Gestão correspondente. Conferir conteúdo e privacidade. Não usar as pastas institucionais como teste.
- Cada diretoria: conectar a própria conta e repetir evento/arquivo no seu quadro. Tentativas em outra diretoria ou em Financeiro/atas/ofícios/regulamento devem ser recusadas.
- Revogar o acesso no Google e tentar ação: deve pedir reconexão, manter o restante do Farol funcional e não repetir automaticamente. Desconectar pelo Farol, conferir revogação, reconectar e repetir um teste.
- Conferir Muse, login Firebase, notificações, PWA e as fases já publicadas. Remover manualmente os arquivos de teste e conferir o espaço gratuito disponível.

Testes automatizados usam apenas respostas Google simuladas, sem contas, consentimento ou chamadas reais. Aprovação da suíte e publicação não comprovam esta homologação; registrar os resultados reais em `VALIDACAO.md` somente após executá-los.
