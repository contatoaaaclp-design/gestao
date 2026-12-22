# Melhorias de navegação, completude e recuperação

Implementação local em 22/12/2026. Este registro não comprova publicação nem validação com contas reais.

## Comportamento

- Busca global abre a tarefa encontrada, inclusive quando ela não está entre os primeiros 100 registros. Busca interrompida cancela a requisição HTTP em andamento. O calendário consolidado também abre o item correspondente.
- Links `/app?board=ID&item=ID` e `/demo?board=ID&item=ID` podem ser copiados nos detalhes. Recarregar ou navegar pelo histórico do navegador preserva o destino. A API revalida acesso ao quadro em cada leitura; tarefas removidas retornam erro explícito.
- Os itens do quadro são lidos em páginas de 100, com cursores por ID e assinaturas em tempo real. Alterações na fronteira de uma página refazem as páginas seguintes. Filtros, ordenação, totais, dependências e painéis só são exibidos após a carga completa. Uma falha mantém o quadro em estado de erro com opção de nova tentativa.
- Comentários, atividades e anexos são consultados pela tarefa aberta. Os 30 mais recentes acompanham atualizações em tempo real; “Carregar anteriores” usa cursor por data e ID, sem limite total fixo. São necessários os novos índices de `firestore.indexes.json`.
- Tabela, Kanban, calendário, Gantt, painel e carga de trabalho têm componentes próprios em `src/board`. Configurações, financeiro, detalhes e visualizações secundárias são carregados sob demanda.
- Falhas de renderização têm tela de recuperação. Alterações e comentários ainda não enviados ficam em `sessionStorage`, separados por conta/quadro/tarefa, e são recuperados nesta aba. Salvar/enviar remove o respectivo rascunho; sair da conta limpa os rascunhos. Também é possível descartá-los explicitamente. A versão original do rascunho é preservada para detectar conflitos.
- A auditoria de acessibilidade bloqueia violações graves e críticas em 18 telas e dois perfis. Foram ajustados contraste, nome acessível da navegação, rolagem de tabelas pelo teclado e restauração de foco dos diálogos.

## Decisões e limites

A paginação dos itens usa o servidor Firestore e preserva o modelo de assinatura existente. A busca textual, a ordenação e os cálculos do quadro continuam locais, sobre o conjunto completo. Isso evita uma consulta extra a cada filtro e permite calcular dependências, fórmulas e Gantt com os mesmos dados. Não foi adicionado um índice externo de busca. Quadros muito grandes ainda exigem leitura e memória proporcionais ao número de itens; paginação não elimina o custo total das leituras.

As assinaturas só confirmam a completude após receber resposta do servidor; resultados vindos apenas do cache não liberam os totais. Sem conexão, o quadro informa a necessidade de reconectar. A publicação de dados no estado compartilhado só ocorre depois de concluir todas as páginas. O diálogo da tarefa permanece montado durante uma recarga do quadro, preservando edição e cronômetro.

As assinaturas de histórico acompanham a parte recente. Registros antigos já carregados não têm assinatura individual; reabrir a aba do histórico refaz a consulta. Os históricos são predominantemente de acréscimo. Os rascunhos locais não substituem o backup e não sobrevivem ao encerramento da sessão do navegador. Armazenamento indisponível não impede editar ou salvar.

## Verificação operacional em homologação

Usar projeto isolado e dados sintéticos. Contas reais, mensagens externas, Push em aparelho e passagem administrativa precisam de conferência pelos responsáveis antes de declarar validação de produção.

| Fluxo | Conferência | Evidência esperada |
| --- | --- | --- |
| Permissões | Mesa, diretoria autorizada, outra diretoria, conta sem convite e suspensa tentam abrir o mesmo link e anexo | Acesso concedido somente aos perfis previstos; negações sem conteúdo privado |
| Quadro extenso | Criar mais de 100 itens, filtrar um antigo, alterar/excluir/inserir nas fronteiras e consultar painel/Gantt | Item localizado, sem duplicação/lacunas; totais completos após carregamento |
| Histórico | Criar mais de 30 registros por tarefa e mais de 100 no quadro; percorrer comentários, atividades e anexos | Histórico antigo acessível, sem misturar tarefas; atualização recente visível |
| Rascunhos | Editar sem salvar, fechar/reabrir, recarregar, alterar a versão em outra sessão e sair da conta | Recuperação nesta aba; conflito explícito; limpeza ao sair |
| Backup | Exportar quadros, permissões, propostas e financeiro; restaurar em projeto vazio; copiar binários e Auth separadamente | Contagens e amostras iguais; anexos acessíveis; destino ocupado recusado |
| Muse | Consultar, propor, aprovar/rejeitar, expirar e revogar uma credencial de teste | Sem escrita direta, sem duplicação e sem aprovação após revogação |
| Google/GitHub | Conectar contas de teste; confirmar um envio/evento; receber ticket e repetir um webhook | Autoria correta, sem duplicação; desconexão interrompe o acesso |
| Push | Ativar em aparelho, receber aviso e desativar | Entrega real registrada; revogação respeitada |
| Troca de gestão | Executar em cópia isolada com contas de teste | Backup, suspensão, convites e arquivo em leitura conferidos; produção intacta |
| Acessibilidade | Navegar só com teclado, ampliar zoom e testar leitor de tela | Foco visível e restaurado, ações nomeadas e conteúdo navegável |

## Antes de publicar

Publicar os índices de histórico no projeto de destino, aguardar ficarem disponíveis e só então publicar o frontend/Worker. O endpoint de leitura por ID e o de paginação do histórico são novos; frontend e Worker devem ser da mesma versão. Usar o fluxo institucional de deploy existente. Não foi executado deploy nesta melhoria.

## Verificações locais em 22/12/2026

- 87 testes unitários aprovados, incluindo permissão de leitura por ID, respostas privadas sem cache, paginação após inserção/exclusão, cursores com datas iguais e recuperação/limpeza de rascunhos.
- 12 testes no emulador Firestore aprovados. Incluem transporte REST real para 45 comentários, leitura de mais de 100 itens, assinaturas paginadas confirmadas pelo servidor, isolamento entre contas e restauração em destino vazio.
- 32 testes e2e aprovados em desktop/celular. Incluem busca e links, histórico do navegador, rascunhos, foco de diálogos, recuperação de falha ao carregar uma tela e explicação de links indisponíveis.
- 36 auditorias axe em 18 telas e dois perfis: nenhuma violação grave/crítica. Não equivale a uma declaração de conformidade integral com WCAG ou teste com leitor de tela.
- TypeScript, build de produção e empacotamento do Worker sem publicação aprovados.
- Pacote principal de JavaScript reduzido de 395,38 kB para aproximadamente 306 kB antes de compressão, cerca de 23%. O pacote compartilhado do Firebase continua acima de 500 kB e permanece como aviso do build. Não foi medido tempo de rede ou desempenho de produção.
- PWA: 12 testes aprovados e três não aplicáveis ignorados. Conferência visual de capturas desktop/celular realizada.

Não foram executados login de titulares, envio externo real, Push em aparelho ou passagem de gestão em produção. O roteiro acima deixa esses resultados separados das evidências locais.
