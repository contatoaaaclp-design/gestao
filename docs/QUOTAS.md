# Consumo de leituras e cotas gratuitas

O plano gratuito do Firestore tem cotas compartilhadas pelo projeto; publicação de código não renova essas cotas. Nenhuma otimização garante consumo ilimitado. Referências: [cotas](https://firebase.google.com/docs/firestore/quotas) e [contabilização](https://firebase.google.com/docs/firestore/pricing).

## Caixa de entrada

O aplicativo usa `GET /api/v1/inbox`, que reúne propostas e notificações, consulta propostas pendentes uma vez e verifica os quadros necessários uma vez por requisição. Não há cache de autorização entre requisições: membro e permissões atuais continuam sendo verificados no servidor. As rotas antigas de propostas e notificações permanecem disponíveis.

Cada pessoa acompanha somente `inboxSignals/{uid}` em tempo real. O documento contém uma revisão aleatória, sem títulos, conteúdo ou IDs de propostas. Criação/expiração/aprovação/rejeição de proposta e criação/leitura de notificação gravam os sinais dos destinatários no mesmo commit da mudança. O cliente não pode escrever ou listar sinais, nem ler o de outra pessoa; a suspensão bloqueia também essa leitura. Os sinais são derivados e não precisam entrar nos backups: abrir uma sessão sempre consulta o conteúdo atual.

O cliente agrupa sinais próximos e mantém no máximo uma requisição em andamento. Sinais recebidos durante uma requisição ficam pendentes para a próxima. Abas ocultas e sem rede não consultam o conteúdo; a volta ao primeiro plano/rede atualiza a caixa. Uma consulta de segurança a cada 15 minutos cobre eventual perda do acompanhamento em tempo real. Permissões/perfil/estrutura dos quadros também provocam revalidação. Erro de cota interrompe novas tentativas automáticas até uma atualização explícita da sessão; falhas transitórias têm espera progressiva. Os listeners de itens/quadros continuam funcionando normalmente.

Uma aprovação ou leitura de notificação atualiza somente a caixa de entrada; não reinicia as assinaturas de membros, quadros e itens. O painel de backup acompanha trabalhos em andamento a cada minuto, mas consulta a cada 30 minutos quando ocioso e adia consultas em abas ocultas.

## Medição reproduzível

`tests/inbox.test.ts` usa 12 quadros, 7 propostas pendentes e 10 notificações no mesmo quadro. Incluindo a leitura de membro feita pela rota, cada atualização cai de 50 leituras no fluxo antigo para 19 no novo. O teste também verifica acesso revogado, propostas expiradas/resolvidas, isolamento de usuário, caixa vazia e limite de chamadas REST em caixas diversas.

`tests/visible-refresh.test.ts` simula uma hora sem mudanças, agrupamento de sinais, duas horas de aba oculta, falta/retorno de rede, sinal durante uma requisição e falhas transitórias/cota.

| Cenário de uma hora visível e sem mudanças | Fluxo antigo | Fluxo otimizado |
| --- | --- | --- |
| Consultas completas da caixa de entrada | 60 | 4 |
| Leituras REST estimadas no cenário acima | 3.000 | 76 |

Redução de aproximadamente 97,5% nesse componente e cenário. A estimativa não é uma medição de produção nem inclui leituras das regras, assinatura do sinal, outros componentes, ações de pessoas, consultas Muse ou ferramentas administrativas. Em uso ativo, mudanças reais continuam consumindo leituras. Cada destinatário passa a receber uma pequena gravação adicional de sinal por alteração; não há gravação periódica de sinais quando nada muda.

Os lotes e cursores do agendador, as precondições de gravação, a confirmação humana e os controles de acesso permanecem preservados. Consultas do Muse, buscas globais, reconexões e validações reais de produção também entram na franquia. Testes de regras são executados em emulador, sem consumir leituras de produção.

## Operação

Após publicar, salvar o trabalho e atualizar as abas abertas para encerrar o código antigo que consultava a cada minuto. Acompanhar a aba de uso do Firestore durante um dia representativo. Se a cota já tiver acabado, o código novo não a recupera; conferir a volta do acesso após liberação. Se houver crescimento relevante de usuários/dados, medir novamente antes de ampliar limites ou contratar planos. Não habilitar faturamento automaticamente.
