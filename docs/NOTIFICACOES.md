# Notificações, propostas e Web Push

Revisado em 28/12/2026 contra `worker/push.ts`, `worker/scheduler.ts` e o fluxo de propostas publicado. Uso: [manual](GUIA-DO-GESTAO.md#notificações-pwa-e-e-mail); e-mail: [EMAIL](EMAIL.md).

## Caixa de entrada e validade

Propostas geram avisos aos revisores permitidos no mesmo commit. A caixa mantém a proposta até resolução; marcar aviso como lido não decide a proposta. Aprovação/rejeição registra revisor e data. Transferência em compartilhado é revista pelo destino ou mesa, sem mover demanda/evento antes de confirmar.

Depois de sete dias completos da criação, a proposta pendente não pode executar: a confirmação verifica o prazo no servidor, ainda que o cron não a tenha marcado como `expired`. O scanner avisa no último dia e depois registra expiração sem renovar validade. Revogação da origem, conta suspensa ou perda de acesso impede aprovação. Contrato: [CONECTOR-MUSE](CONECTOR-MUSE.md).

Demandas operacionais Marine têm lembretes um mês, 15 dias, sete dias e um dia antes; mês respeita o último dia válido do calendário. O destinatário é responsável ativo com acesso ou conta institucional da diretoria/mesa. Sem prazo, há cobrança semanal posterior. Bloqueadas/Paradas atrasadas há pelo menos dois dias escalam à mesa com motivo/próximo passo ou indicação de ausência. Concluídas, excluídas, arquivadas e fichas gerenciadas não entram nesse fluxo. Ofícios mantêm lembretes próprios em D−3/D/D+1. Regras personalizadas e e-mail podem produzir avisos adicionais.

A caixa acompanha um sinal privado por usuário, agrupa mudanças e faz consulta de segurança a cada 15 minutos, adiando em aba oculta/sem rede. Não há consulta completa a cada minuto. Detalhes de consumo: [QUOTAS](QUOTAS.md).

## Web Push — até cinco aparelhos

Configurações → **Notificações neste aparelho**. A permissão depende de clique; a Caixa de entrada funciona sem Push. O convite inicial respeita dispensa, intervalo mínimo de sete dias, três impressões totais e no máximo uma por sessão. Preferência do convite é local ao navegador/aparelho.

Cada conta pode registrar até cinco inscrições. Ativar outro aparelho preserva os demais; desativar remove só o correspondente. O navegador identifica o aparelho sem e-mail. A inscrição antiga é migrada ao registrar um novo aparelho; o mesmo endpoint não recebe duas inscrições nessa migração. No sexto aparelho, desative um antes de cadastrar outro.

Preferências de propostas e prazos/outros avisos valem para a conta inteira. Silenciar não remove avisos internos. “Ativo neste aparelho” exige permissão e correspondência com a inscrição do servidor; a tela revalida ao abrir/retornar ao app. Inscrição local sem correspondente é renovada após clique explícito de reativação, sem novo pedido nativo quando a permissão já existe.

Cada inscrição tem resultado e até três tentativas; inscrições já aceitas não recebem novo envio na retomada da rodada. Não é garantia de entrega exatamente uma vez após falha de transporte/processo. 404/410 remove inscrição vencida. Erro definitivo preserva o aviso interno. Mensagem Push é genérica, sem nomes de quadros/itens, valores financeiros ou tokens na tela bloqueada. O envio revalida conta/acesso e trata redirecionamentos sem segui-los.

Diagnóstico `GET /api/v1/push/diagnostics` consulta páginas de 20 avisos, respeita acesso atual e omite endpoints/chaves. Aceite do provedor não comprova exibição. A fase Push volta a cada oito minutos; navegador/rede/bateria podem atrasar. Em iPhone/Safari, instalar PWA e conferir suporte no aparelho real.

## Configuração institucional

Preserve as chaves existentes. Quando for necessário configurar ambiente novo, cadastre `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT` como segredos no Worker. Par VAPID pode ser gerado com ferramenta estabelecida em terminal seguro; guarde no cofre institucional, sem Git/variável VITE. Use `npx wrangler secret put NOME_DO_SEGREDO`. Sem os três campos, a tela informa configuração pendente. Inscrições e chaves não entram no backup.

Recebimento automático com Android/PWA fechado foi confirmado em 28/12. Entrega em vários aparelhos, Safari/iPhone e aparência física do novo badge ainda exigem conferência: [VALIDACAO](VALIDACAO.md). A atualização do símbolo não exige trocar VAPID nem reinstalar.
