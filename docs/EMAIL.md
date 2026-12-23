# E-mail transacional do Farol

Implementação inicial de 23/12/2026; modelo visual reformulado em 23/12/2026. Na validação operacional de 23/12/2026, a mesa informou conta Resend Free (`contato.aaaclp@gmail.com`), domínio `aaaclp.com` verificado, `RESEND_API_KEY` cadastrado no Worker, tela **Configurações → Notificações por e-mail** exibindo **“E-mail configurado.”** e recebimento do e-mail de teste vindo de `farol@aaaclp.com`. Nenhuma conta, assinatura paga, cartão ou alteração de DNS é criada pelo código.

## Modelo visual e compatibilidade

O template HTML e texto puro (`emailTemplate` em `worker/email-queue.ts`) usa layout institucional em tabelas com estilos inline, largura máxima de 600 px, `role="presentation"` e bloco condicional para Outlook (`mso`):

- **Cabeçalho:** brasão colorido oficial da Atlética (`${APP_ORIGIN}/brand/aaaclp-brasao.png`, PNG transparente 256×256 derivado da arte oficial enviada pela mesa, com texto alternativo `Brasão da AAA XXVI DE NOVEMBRO`), acompanhado de `AAA XXVI DE NOVEMBRO` e `Farol · Notificação interna`. O arquivo em tons de cinza `/letterhead/aaaclp.png` permanece intacto para os ofícios em PDF. Não usa o símbolo do Farol/Gestão Marine como marca do e-mail.
- **Paleta (acentos Gestão Marine):** azul profundo `#071C30`, creme `#F5EEDD` e aqua `#28D7D1`, com alto contraste para texto e botões.
- **Corpo:** título claro da categoria, contagem de itens agrupados e um cartão por registro com **Quadro**, **Item**, **Prazo** (datas ISO `AAAA-MM-DD` exibidas em `DD/MM/AAAA`), **Responsável**, resumo revisado quando houver (fechamento semanal) e botão direto para o item no Farol. Campos ausentes ou em branco viram `a definir`, sem inferências.
- **Rodapé:** assinatura `Farol · AAA XXVI DE NOVEMBRO`, instrução para desligar o tipo de aviso em **Configurações → Notificações por e-mail** e aviso de que respostas vão para `contato.aaaclp@gmail.com` (`EMAIL_REPLY_TO`).
- **Sem imagens / texto puro / celular:** conteúdo completo permanece legível se o cliente bloquear imagens; a versão texto puro traz os mesmos campos e links; layout responsivo sem rolagem horizontal em telas estreitas.

Na tela **Configurações → Notificações por e-mail**, enquanto a consulta inicial `/email` ainda não respondeu, a interface exibe um estado neutro (`Verificando configuração…`), evitando o falso aviso de configuração pendente. Em caso de falha na consulta, exibe mensagem neutra de erro. Nenhum polling ou leitura adicional no Firestore foi acrescentado.

## Configuração manual pela mesa

1. Criar uma conta institucional no [Resend](https://resend.com), usando o plano **Free** de e-mails transacionais. Não habilitar upgrade, excedentes pagos nem outros serviços pagos. O limite contratado neste projeto é 100 envios/dia e 3.000/mês. Reservar a conta para os avisos do Farol; outros aplicativos compartilham a cota do provedor.
2. Em Domains, adicionar `aaaclp.com`. Na conta Cloudflare do contato, abrir DNS → Records e copiar **exatamente os nomes, tipos, conteúdos e prioridades fornecidos pelo Resend** para DKIM e SPF/retorno de mensagens. Registros que admitem proxy devem ficar DNS only. Não inventar chaves DKIM ou substituir registros MX de recebimento existentes. Não criar dois SPF no mesmo nome: se houver um SPF, revisar a composição antes de alterar. O remetente sugerido é `Farol AAA CLP <farol@aaaclp.com>`; as respostas vão para `contato.aaaclp@gmail.com`.
3. Conferir o DMARC existente em `_dmarc.aaaclp.com`. Se ausente, iniciar com `v=DMARC1; p=none`, acompanhar a autenticação e revisar a política antes de torná-la restritiva. Não substituir uma política institucional já definida. Voltar ao Resend e verificar os registros até o domínio aparecer como Verified. A configuração não exige contratar uma caixa postal no domínio.
4. Gerar uma API key **Sending access**, limitada ao domínio, e guardá-la no cofre institucional. No computador autorizado, executar `npx wrangler secret put RESEND_API_KEY` e colar a chave **somente no prompt interativo local**. Nunca enviar a chave por mensagem/chat, ticket, PR ou screenshot; nunca criar variável `VITE_RESEND_API_KEY`, incluí-la em `wrangler.jsonc` ou versioná-la. O pipeline usa o segredo já cadastrado no Worker.
5. Conferir as variáveis de servidor `EMAIL_FROM` e `EMAIL_REPLY_TO` em `wrangler.jsonc`. O pipeline publica também a fila `EMAIL_QUEUE`, um Durable Object com backend SQLite disponível no Workers Free. Não trocar o plano Cloudflare. O Worker continua com o nome técnico `gestao` e domínio público `farol.aaaclp.com`.
6. Entrar nas seis contas autorizadas após a publicação. O cadastro de destinatários na fila usa os membros já lidos no login e na listagem existente de membros; não faz uma varredura nova no Firestore. Se o membro ainda não foi observado, os avisos aguardam esse cadastro. A listagem habitual de membros pela mesa também o preenche. Somente conta ativa com acesso recebe o aviso.
7. Como mesa/admin, abrir **Configurações → Notificações por e-mail → Enviar e-mail de teste**. O teste é enfileirado para a própria conta autenticada, também respeita os limites, e não aceita destinatário livre. Confirmar recebimento na caixa de entrada/spam. A mensagem “enfileirado” não comprova entrega.

Fontes: [Resend no Cloudflare](https://resend.com/docs/guides/dns/cloudflare), [guia oficial Workers/Resend](https://developers.cloudflare.com/workers/tutorials/send-emails-with-resend/), [preços Resend](https://resend.com/pricing), [Durable Objects Free](https://developers.cloudflare.com/durable-objects/platform/pricing/).

## Eventos, destino e preferências

| Categoria | Destino | Padrão |
|---|---|---|
| Proposta Muse aguardando confirmação | Conta dona do quadro; mesa para quadros sob sua responsabilidade | Ligado |
| Prazo em um dia ou vencido há um dia | Conta da diretoria responsável, pelos dados reais do item/quadro | Ligado |
| Nova atribuição ou mudança de responsável/diretoria | Conta da diretoria responsável; usa também o membro já validado na atribuição | Desligado |
| Fechamento semanal confirmado | Mesa; contém o resumo revisado enviado no fechamento | Desligado |
| Encaminhamentos de ata confirmados | Conta da diretoria do destino, somente seus próprios encaminhamentos | Desligado |

Cada conta salva as categorias em Configurações. A preferência é reavaliada antes do envio. O fechamento semanal mantém a regra existente de sexta após 17h30 em São Paulo, primeiro fechamento em 08/01/2027; não cria um fechamento automático nem consulta os quadros novamente para compor o e-mail. Os avisos de prazo usam a varredura existente, sem polling adicional. Ausências viram “a definir”. Os templates não recebem o texto integral da ata, notas financeiras, comentários ou anexos. FINANCEIRO exige mesa/admin, mesmo se outro atributo de visibilidade estiver incorreto.

## Fila, falhas e privacidade

O evento é gravado atomicamente com a alteração original em `automationEvents`. O job já existente transfere o snapshot para o Durable Object e só então remove o evento. Falha na transferência preserva o evento, sem descarte após três tentativas. O Durable Object agrupa até 50 itens por lote e respeita uma janela móvel de 15 minutos por conta/categoria; excedentes ficam em lotes posteriores. O teste administrativo usa a janela de envio da categoria semanal e pode ser adiado por ela.

Reservas persistentes limitam a 100 tentativas/dia e 3.000/mês, incluindo testes e retries. É uma contagem conservadora para garantir o teto, sem painel de cota. No limite diário aguarda 00h UTC seguinte; no mensal, o primeiro dia do mês seguinte. Recusas explícitas de cota do Resend aguardam o reset. Erros transitórios usam backoff exponencial, de dois minutos até uma hora. Não há contratação automática nem mudança de plano.

Marcadores persistentes deduplicam eventos entre retries e redeploys. O payload de uma tentativa fica congelado, usando a mesma chave de idempotência do Resend. O provedor [mantém essa chave por 24 horas](https://resend.com/features/email-api). Após 23 horas de entrega incerta, o lote é **retido para conferência**, sem novo envio automático. Erros permanentes de configuração também retêm o lote. Há aviso de pendência para admin nas Configurações e registro `email_requires_review` no Worker, com ID do lote e motivo, sem corpo da mensagem. Esse limite evita prometer uma garantia de exatamente uma entrega que o provedor não oferece depois da expiração da chave.

Mudanças de membros e quadros suspendem os envios relacionados antes de alterar o Firestore, e só liberam a respectiva operação após confirmar o snapshot atualizado. Locks de operações concorrentes são independentes; snapshots antigos não desfazem uma revogação. Uma falha de transporte com resultado incerto mantém a suspensão e aparece na contagem de pendências para admin. Conflitos CAS definitivamente rejeitados liberam apenas seu próprio lock. Alterações institucionais devem continuar passando pelo Worker; mudanças diretas pelo console Firebase exigem manutenção e reconciliação antes de reativar envios.

Para uma pendência: conferir o ID/motivo nos logs do Worker, verificar entrega no painel do Resend e corrigir configuração/permissão. A fila preserva os dados necessários ao envio enquanto pendentes; logs de sucesso/falha guardam apenas estado, tentativas, quantidade, horário e status HTTP. Não apagar a fila, marcadores ou migração para tentar corrigir um problema. Retomar um lote incerto exige confirmação administrativa de que não foi entregue; qualquer manutenção da fila deve preservar a chave original e os marcadores de eventos. Não reenviar cegamente nem imprimir payloads/chaves em logs.

Manutenção autenticada, restrita à mesa/admin e recusada ao conector:

- Após conferir no Resend que um lote retido **não foi entregue** e corrigir o motivo, `POST /api/v1/email/retry` com `{ "batchId": "UUID obtido no log", "confirmedNotDelivered": true }` retoma o mesmo lote e a mesma chave. Não usar quando houver entrega confirmada ou dúvida.
- Para suspensão de permissões após falha de transporte, interromper alterações concorrentes, conferir os dados atuais no Farol e enviar `POST /api/v1/email/reconcile` com `{ "reviewed": true }`. Essa ação administrativa explícita lê somente os documentos suspensos para reconciliar o espelho; não é polling nem leitura usada para montar mensagens. Não libera locks que surgirem depois do snapshot da manutenção.

Essas rotas usam a sessão Firebase normal da mesa; não aceitar nem compartilhar API key do Resend como autenticação. Manutenção e reenvio não são executados automaticamente nem fazem parte dos testes com contas reais.

## Homologação com conta real

Já validado manualmente em 23/12/2026 (conforme relato da mesa): conta Resend Free (`contato.aaaclp@gmail.com`), domínio `aaaclp.com` verificado, `RESEND_API_KEY` no Worker, tela exibindo “E-mail configurado.” e e-mail de teste recebido pela mesa vindo de `farol@aaaclp.com`.

Ainda pendente: conferir o novo modelo visual recebido na mesa (incluindo exibição com imagens bloqueadas e no celular), autenticação SPF/DKIM/DMARC no cabeçalho recebido, proposta real chegando só à diretoria dona, preferências e isolamento entre diretorias, prazo real e encaminhamentos, e resumo semanal após fechamento. Aprovação automatizada com Resend mockado não comprova entregabilidade, spam ou acesso às contas reais. Registrar resultados em `docs/VALIDACAO.md` sem segredos.
