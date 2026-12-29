# Google — Agenda, Drive e diagnóstico

Revisado em 28/12/2026 no código publicado `e367967`. Operação simples: [manual](GUIA-DO-GESTAO.md#google-agenda-drive-e-anexos). Homologação real de Agenda/PDF da mesa: [VALIDACAO](VALIDACAO.md). O diagnóstico das outras contas é estado registrado, não prova de funcionamento atual no provedor.

## Conectar e configurar OAuth

Login Google do Firebase e integração Agenda/Drive são conexões distintas. Cada titular conecta a própria conta em Configurações → Integrações; o backend compara o e-mail verificado com o membro ativo. Escolher outra conta recusa/revoga a autorização recém-recebida. Estado OAuth de dez minutos, uso único e PKCE protegem o retorno; tokens cifrados ficam somente no backend.

Na configuração institucional, reutilize o projeto/cliente existente quando corresponder ao ambiente. Habilite Google Calendar API e Google Drive API. Escopos usados: `openid`, `email`, `https://www.googleapis.com/auth/calendar.events`, `https://www.googleapis.com/auth/drive.file`. Não habilite Gmail/Contatos/Docs/Sheets/Forms para este fluxo.

Cliente OAuth: aplicação Web, origem `https://farol.aaaclp.com`, callback exato `https://farol.aaaclp.com/api/v1/integrations/google/callback`. O callback Firebase é outro. Branding: Farol; página inicial na origem acima; política em `/privacidade`; contato institucional `contato.aaaclp@gmail.com`. O site não configura automaticamente o console Google.

Para operação duradoura, conferir Audience externo e publicação OAuth em produção; ambiente Testing pode limitar a duração dos refresh tokens desses escopos. Publicar o consentimento não conclui verificação nem elimina bloqueios das políticas Google. Confira as condições atuais no console e nas [políticas OAuth](https://developers.google.com/identity/protocols/oauth2/policies). Não ativar faturamento/Workspace/plano pago para este procedimento.

Segredos `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` ficam no Worker. Preserve a `INTEGRATION_KEY` existente: outras conexões também dependem dela. Não cadastrar valores em Git, variável VITE, chat ou PR. Configuração geral: [CONFIGURAR-CLOUDFLARE-FIREBASE](CONFIGURAR-CLOUDFLARE-FIREBASE.md).

## Regra atual da Agenda

A fonte de roteamento é `shared/calendar.ts`; ela prevalece sobre descrições históricas de 27/12.

1. Atas/Financeiro e quadros exclusivos da mesa usam Mesa.
2. Quadro de diretoria usa a diretoria dona.
3. Nos compartilhados, atribuição a uma pessoa da Mesa usa Mesa; depois prevalece a diretoria explicitamente registrada no item; sem ela, a diretoria do responsável. Sem definição, Mesa.
4. Sem conexão válida/escopo da diretoria, usa a Agenda da mesa e exibe motivo. Se ambas estiverem indisponíveis, mostra erro sem criar evento.

A transferência confirmada pode mudar a diretoria explícita mesmo mantendo o responsável antigo. Na migração, remove-se o evento anterior antes de criar o destino; falha de remoção bloqueia a nova cópia. Não há cópia adicional para acompanhamento da mesa. Conta anterior sem autorização precisa ser reconectada para remover seu evento.

**Enviar à Agenda** em item salvo autoriza vínculo contínuo. Proposta confirmada com data também autoriza e tenta enviar; falha externa não desfaz o item. Itens antigos sem vínculo só são enviados por ação explícita ou seleção com prévia de até 20. O lote grava intenções, processadas pelo scanner; não faz vinte chamadas externas síncronas.

Sem horários, usa prazo ou data da reunião para evento de dia inteiro. Com `eventStartAt`/`eventEndAt` ISO com offset e `eventTimeZone` IANA, usa horários explícitos. Ambos são obrigatórios, fim posterior e duração máxima de 31 dias. A interface interpreta no fuso do aparelho; mudar só `due` não desloca esses horários. Evento inclui diretoria, próximo passo e link ao item.

Mudanças de título/descrição/data/status/atribuição sincronizam o vínculo. Concluir/arquivar/excluir/retirar a data remove o evento; reabertura reserva outro ID. Remover da Agenda exclui e desliga o vínculo. Não há sincronização Google → Farol. IDs determinísticos, reserva e precondições permitem retomar sem criar cópia após resposta perdida.

Falhas temporárias usam backoff até cinco tentativas; reconexão/ação humana não entra em repetição contínua. Fallback é reavaliado após pelo menos 15 minutos, na passagem do scanner. O agendamento limitado não garante horário exato. `invalid_grant`/401 exige reconexão; erros temporários não descartam refresh token.

## Drive, anexos e atas

O dono do Drive é determinado pelo quadro, independentemente do roteamento da Agenda. Quadro de diretoria usa a própria conta institucional; gerais/compartilhados, atas, Financeiro, ofícios e regulamento usam Mesa. Ser administrador não permite exportar quadro de diretoria ao Drive da mesa.

**Salvar arquivo no Drive** aceita até 10 MB e cria em pasta Farol do aplicativo, guardando ID/nome/link no item. Não escolhe pasta externa por URL/ID. `drive.file` dá acesso aos arquivos disponibilizados/criados pelo app, não a todo o Drive. Não há compartilhamento automático; uma pasta compartilhada manualmente pode transmitir permissões aos arquivos e deve ser conferida pela mesa.

**Exportar ata ao Drive**, exclusiva da mesa em quadro de atas, exige item salvo, gestão de destino e confirmação explícita. Cria PDF institucional ou TXT UTF-8 em Farol / Gestão AAAA, sem criar Google Docs nativo. PDF tem cabeçalho AAACLP/Farol e paginação; metadados vinculados à versão tornam a repetição determinística. IDs Google são reservados antes da criação para retomar a mesma tentativa sem duplicar. Nova exportação confirmada pode gerar nova versão.

Anexos Supabase da aba Arquivos são separados do Drive: bucket privado, até 10 MB, URLs temporárias emitidas após autorização. Desconectar Google revoga/apaga credenciais, não apaga arquivos no Drive. Se a revogação falhar, a tela pede nova tentativa.

## Diagnóstico e retomada

Mesa: Configurações → Integrações → **Contas institucionais**, consulta explícita das seis contas. `GET /api/v1/integrations/health` mostra membro ativo, escopos, necessidade de reconexão, últimas sincronizações e erro/próxima tentativa de Agenda. `liveProviderCheck:false`: não chama o Google para testar consentimento. Não expõe tokens.

Quadro: **Pendências da Agenda → Consultar / atualizar** ou `GET /api/v1/boards/{boardId}/google/queue`. Inspeciona 50 itens por página, com destino pretendido/real, erro, fallback e próxima tentativa. Continue `nextPageToken` como `pageToken` mesmo após página vazia. Tentar novamente exige permissão atual sobre o item. A consulta não cria eventos nem varre automaticamente todos os quadros.

Roteiro real das outras contas, transferência/fallback/reconexão e formato TXT: [VALIDACAO](VALIDACAO.md). Rotas antigas de Gmail e agenda avulsa são recusadas com orientação para os itens. O e-mail transacional é [Resend](EMAIL.md), sem escopo Gmail.
