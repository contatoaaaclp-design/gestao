# Guia do Farol — manual oficial da Gestão Marine 2027

Revisado em 28/12/2026 contra o código publicado `e367967` e as evidências de [validação](VALIDACAO.md). Este é o manual de uso da mesa e das diretorias. Configuração técnica e procedimentos administrativos estão no [índice](README.md).

Acesse **https://farol.aaaclp.com/app**. A demonstração em `/demo` usa exemplos salvos apenas no navegador; registre o trabalho institucional em `/app`.

## Acesso e contas

Entre com Google usando a conta institucional da sua área. O login dá acesso ao Farol; a conexão com Agenda e Drive é feita separadamente em Configurações → Integrações.

| Área | Conta | Papel |
| --- | --- | --- |
| Mesa | contato.aaaclp@gmail.com | Administração e Financeiro |
| Esportes | esportes.aaaclp@gmail.com | Diretoria |
| Eventos | eventos.aaaclp@gmail.com | Diretoria |
| Marketing | social.aaaclp@gmail.com | Diretoria |
| Sociocultural | socio.aaaclp@gmail.com | Diretoria |
| Produtos | produtos.aaaclp@gmail.com | Diretoria |

Se aparecer acesso pendente, use **Verificar convite**. A mesa cria/renova convites em Configurações → Equipe; eles valem sete dias e não são enviados por e-mail automaticamente. Convite vencido exige renovação, sem repetir a importação de dados. Conta suspensa precisa ser tratada pela mesa. Recuperação do primeiro administrador: [configuração](CONFIGURAR-CLOUDFLARE-FIREBASE.md).

A diretoria lê seus quadros e os compartilhados autorizados, edita o próprio quadro e suas demandas nos compartilhados. A diretoria explícita da demanda determina a edição; na ausência dela, considera-se a conta responsável. Estrutura, documentos e automações de quadro compartilhado ficam com a mesa. FINANCEIRO permanece exclusivo da mesa; uma credencial Muse não amplia esse acesso. Quadros encerrados em leitura recusam alterações.

A pessoa responsável indicada na demanda e a conta usada para entrar são informações distintas. Não crie contas adicionais apenas para escrever um nome. Suspensão preserva autoria e histórico. [Estrutura Marine e importação](MARINE-2027.md).

## Quadros e demandas

1. Na lateral, abra Gestão do trabalho e escolha o quadro.
2. Use **Novo item** ou a linha de adição do grupo. Dê um título claro e registre a diretoria e o responsável conhecidos.
3. Preencha prazo quando houver data definida. Quando faltar, deixe a definir e registre o próximo passo; não invente uma data.
4. Use os detalhes para descrição, notas, links, subtarefas, comentários, anexos, histórico e tempo. Em Bloqueado/Parado, informe motivo e próximo passo.
5. Na tabela, alterações rápidas são enviadas ao servidor. Nos detalhes, use **Salvar alterações**. Documentos também têm salvamento explícito.

Status: Não iniciado, Em andamento, Parado, Bloqueado e Feito. Prioridades: Baixa, Média, Alta e Urgente. Comentários e menções respeitam o acesso à demanda.

A tabela lê o quadro em páginas de 100 e só libera filtros, totais e cálculos após a carga completa confirmada pelo servidor. Se houver falha, use a opção de tentar novamente. Kanban, cartões, calendário, Gantt, painel e carga de trabalho oferecem outras visões do conjunto. Ao mudar um prazo com dependências, a prévia permite cancelar, mudar só a demanda original ou confirmar a cadeia permitida; editar um lote não reprograma sucessores.

**Adicionar coluna** permite, entre outros tipos, seleção, etiquetas, moeda e localização. Em Opções, revise nomes/cores; excluir uma opção mostra itens/modelos afetados. Valores monetários operacionais não substituem o livro Financeiro. CSV e JSON estão disponíveis no quadro.

Para ganhar tempo: **Ctrl/Cmd + K** abre comandos; cartões ajudam no celular; modo compacto/confortável é preferência local. Visualizações nomeadas guardam busca, filtros, ordenação, agrupamento e tipo; pessoais são do autor, compartilhadas exigem gestão do quadro. Em produção ficam no servidor e reaparecem em outros aparelhos. O painel lateral navega entre demandas e pede resolver rascunhos/comentário/cronômetro antes de avançar.

A edição em lote começa com seleção de até 20 demandas e **prévia**. Confira antes/depois e confirme; acompanhe os resultados individuais até terminar. O lote pode ter sucessos e falhas e é retomado automaticamente pela interface. Item alterado por outra pessoa exige nova prévia. **Desfazer**, quando disponível no lote aberto, só reverte versões que continuam iguais; não há garantia de desfazer todos os resultados recuperados. [Contrato técnico](CONECTOR-MUSE.md).

## Encontrar e acompanhar trabalho

A busca global consulta os quadros permitidos, incluindo arquivo histórico; financeiro só aparece à mesa. Digite pelo menos dois caracteres e acompanhe a paginação. O resultado abre a demanda, mesmo fora da primeira página. Nos detalhes, copie seu link para reencontrá-la com as mesmas verificações de acesso.

**Minhas demandas** filtra por pessoa/conta e diretoria. A Visão geral reúne pendências e permite configurar widgets; use Atualizar widgets para consultar o conteúdo. A mesa encontra demandas atrasadas, bloqueadas ou paradas em Precisa de atenção. Resumos que atingem seu limite indicam isso; números parciais não devem ser usados como totais oficiais.

O **Calendário** da lateral consolida datas dos quadros ativos acessíveis, com filtro por diretoria. Ele é diferente da integração com Google Agenda. Itens sem data não recebem compromisso inventado.

## Muse, propostas e transferência de diretoria

Em Configurações → Conector Muse, gere a credencial da sua conta e guarde-a no armazenamento seguro do Muse. A chave aparece uma vez. Importe/atualize `https://farol.aaaclp.com/api/v1/openapi.json` e consulte as permissões antes de usar o conector. A API publicada é **1.4.0**; busca, contexto, documentos e lotes estão na [referência do conector](CONECTOR-MUSE.md).

Para as novas credenciais de diretoria, o fluxo é leitura e propostas, com validade de 365 dias. **Pedido no Muse → proposta na Caixa de entrada → conferência humana → confirmar ou recusar no Farol.** A proposta pendente não altera a demanda. Confira quadro, destino e antes/depois. Ela vence sete dias após a criação; ler o aviso não decide nem renova a proposta. Rejeição, aprovação e expiração ficam registradas. Revogação, suspensão e perda de acesso impedem aprovar uma origem inválida.

Para transferir uma demanda sua em quadro compartilhado, abra os detalhes → **Propor transferência** e escolha o destino. O destino confirma ou recusa na Caixa de entrada em até sete dias; a mesa também pode decidir. Pelo Muse, proponha somente a mudança de `department`, sem outros campos. Até a confirmação, demanda e evento continuam na origem. Depois, a diretoria explícita passa a determinar a edição e o destino da Agenda, ressalvadas as regras institucionais de Atas/Financeiro e atribuição à mesa.

A mesa também dispõe de perfis de credencial com escrita direta, com ou sem exclusão, quando os autoriza explicitamente; nesses perfis a operação executa sem proposta intermediária. Tokens anteriores conservam seu contrato. Aprovar propostas e gerir credenciais continuam exigindo sessão humana. Esta documentação não altera nenhum perfil ou permissão.

## Google Agenda, Drive e anexos

Cada titular conecta a própria conta em Configurações → Integrações. O consentimento usa Agenda e `drive.file`; o login Firebase é separado. Gmail não faz parte dessa integração. Configuração OAuth e tratamento de falhas: [GOOGLE](GOOGLE.md).

No item salvo, **Enviar à Agenda** usa o prazo/data de reunião ou os horários explícitos. Sem horários, cria evento de dia inteiro; com horários, informe início e fim e confira o fuso do aparelho. O fim precisa ser posterior e a duração máxima é 31 dias. Alterar só o prazo não desloca horários explícitos. O evento leva link de retorno ao Farol, diretoria e próximo passo. Proposta confirmada com data autoriza o envio automático; eventual falha Google não desfaz a demanda.

Quadro de diretoria usa sua Agenda; Atas/Financeiro ficam na mesa. Em compartilhados, atribuição à mesa prevalece; depois vale a diretoria explícita, e na ausência dela a do responsável. Sem ambas, mesa. Se a conexão da diretoria falhar, o item mostra o uso da Agenda da mesa e o motivo. Na migração, o evento antigo é removido antes de criar o novo; falha de remoção bloqueia a migração. Concluir, arquivar, excluir ou retirar a data remove o evento vinculado; **Remover da Agenda** também desliga o vínculo.

No quadro, **Pendências da Agenda → Consultar / atualizar** mostra erros, próximos horários de tentativa e uso da mesa. Continue as páginas, mesmo vazias, quando houver cursor. A seleção oferece envio à Agenda com prévia dos primeiros 20 itens. A mesa consulta as seis contas em Integrações → Contas institucionais: é diagnóstico do estado registrado, sem testar o Google ao vivo.

Na aba **Arquivos**, envie anexos de até 10 MB ao Supabase privado. Download exige acesso ao quadro e usa URL temporária. **Salvar arquivo no Drive** é outra ação: cria arquivo na pasta Farol da conta dona do quadro. O Drive de quadro compartilhado é da mesa; o de quadro de diretoria é daquela diretoria. Permissões do Drive são próprias: confira qualquer compartilhamento manual da pasta.

Para ata salva, a mesa usa **Exportar ata ao Drive**, escolhe PDF institucional ou TXT, gestão de destino e confirma. O arquivo fica em Farol / Gestão AAAA. PDF tem cabeçalho AAACLP/Farol e paginação; não é Google Docs. Repetir a mesma tentativa não duplica o arquivo. A revisão **Ata → revisar encaminhamentos** permite conferir o texto, editar ações e escolher destinos antes de confirmar. Datas/responsáveis ausentes permanecem a definir. A conferência da Agenda no encaminhamento é humana; não confunda essa confirmação com o botão de enviar evento.

## Notificações, PWA e e-mail

A **Caixa de entrada** reúne propostas e avisos. Demandas operacionais lembram um mês, 15 dias, sete dias e um dia antes; sem prazo há cobrança semanal posterior. Bloqueadas/Paradas atrasadas há pelo menos dois dias escalam à mesa. O cron percorre lotes, sem horário exato garantido. [Destinatários e regras](NOTIFICACOES.md).

Em Configurações → **Notificações neste aparelho**, clique para ativar Push e autorize no navegador. Até **cinco aparelhos por conta**; ativar outro preserva os anteriores, e desativar remove apenas o atual. Preferências de propostas e prazos/outros avisos valem para a conta inteira; silenciar Push mantém a Caixa de entrada. “Ativo neste aparelho” exige inscrição local e no servidor. O diagnóstico mostra tentativas; aceite do provedor não comprova exibição. Não é preciso trocar chaves ou reinstalar para receber a atualização do símbolo da notificação.

Android: use Instalar aplicativo no site/menu do navegador. iPhone/iPad: Safari → Compartilhar → Adicionar à Tela de Início. A instalação usa o mesmo login. Quando houver atualização, salve o trabalho e use **Atualizar aplicativo**. Offline, até cinco quadros já abertos podem ser lidos com o horário da cópia; sem edição ou fila de alterações. Sair da conta limpa o cache. Sem rede, não é possível confirmar uma revogação ocorrida depois da cópia. Anexos e integrações precisam de conexão.

Em Configurações → **Notificações por e-mail**, escolha as categorias. Propostas e prazos vêm ligados; atribuição, fechamento semanal e encaminhamentos vêm desligados. E-mail usa Resend e não pede acesso ao Gmail. A mesa já confirmou recebimento do teste em 23/12. Envios são agrupados e limitados; “enfileirado” não significa entregue. [Configuração e manutenção](EMAIL.md).

## Financeiro e operações

A mesa registra entradas/saídas, data, descrição, categoria, evento/diretoria, meio de pagamento e comprovante HTTPS no FINANCEIRO. Valores usam BRL em centavos; confira filtros, totais e CSV. O saldo operacional com extrato depende de extrato confirmado e Pix posteriores com horário conhecido; pendências ocultam o número. Isso não consulta saldo bancário em tempo real.

CSV Cora tem mapeamento explícito, prévia de até 200 linhas, deduplicação e confirmação humana. Orçamento compara previsto/realizado por evento e permite vínculo a item. Não há movimentação bancária automática. Em Produtos, revise pedido e confirme pagamento antes da baixa de estoque; preço, custo e chave Pix precisam ser informados pela área.

Modo evento reúne delegações, alojamentos, ônibus, credenciamento/QR, turnos e checklist, com acesso operacional da mesa/Eventos/Esportes conforme o quadro. Patrimônio registra empréstimos/devoluções e local. Ofícios exigem conferência do contador anual pela mesa; cancelamento preserva número. Retrospectiva guarda memória e anexos do evento; encerramento confirmado bloqueia o quadro. [Limites operacionais](MARINE-2027.md).

## Formulários, modelos e recorrências

No quadro com permissão de gestão, configure formulário: campos, colunas de destino, ordem, ajuda, obrigatoriedade, grupo, mensagem e período de recebimento. Gere/regenere ou revogue o link; confira respostas e CSV. Cada envio guarda respostas/rótulos na demanda. Permite um anexo de até 10 MB, sem link público para ler os arquivos. Há proteção por IP e honeypot; o formulário não concede acesso ao quadro.

Em um item salvo, use **Salvar item como modelo reutilizável**; em Modelos → Usar modelo, revise os dados da nova demanda. Para recorrência, informe semanal/quinzenal/mensal, primeira data e responsável opcional, marque **Gerar automaticamente** e salve. Desmarcar e salvar pausa. Requer backend e permissão atual; uma execução repetida não duplica a ocorrência. A data gerada vira prazo, e ocorrências atrasadas são recuperadas uma por ciclo. Não funciona automaticamente no demo.

**Automatizar** oferece regras/receitas com até três etapas e dez regras por quadro, sem cascata recursiva. Confira destinatários, status e efeitos antes de habilitar.

## Continuidade e problemas comuns

A mesa acompanha o backup mensal e baixa cópias em Dados e arquivos. JSON não inclui binários de anexos, contas Auth ou credenciais; siga [backup e restauração](BACKUP-E-RESTAURACAO.md). Para preparar outro ano, use o checklist de [troca de gestão](TROCA-DE-GESTAO.md), sem reimportar exemplos nem apagar o histórico.

| Situação | Como resolver |
| --- | --- |
| Acesso pendente/convite vencido | Verificar convite; pedir à mesa renovação ou revisão do cadastro |
| Não consigo editar | Conferir diretoria da demanda, papel da conta e quadro em leitura |
| Conflito ao salvar | Reabrir a versão atual e revisar o rascunho antes de salvar; não sobrescrever às cegas |
| Agenda com erro ou destino Mesa | Abrir pendências, conferir conexão do titular/destino e tentar novamente quando permitido |
| Drive recusa operação | Usar a conta dona do quadro e reconectar Agenda/Drive se solicitado |
| Push bloqueado/inativo | Rever permissão do navegador e inscrição em Configurações; no sexto aparelho, desativar um dos anteriores |
| E-mail não chegou | Conferir spam/preferências; a mesa verifica fila e limites conforme EMAIL |
| Cota esgotada | Aguardar liberação e conferir consoles; atualizar código não repõe franquia |
| Sem rede | Consultar cópia identificada como offline; reconectar para editar e usar anexos |

**A validar no uso institucional:** formulário/QR em operação real; outras contas Google, incluindo transferência/fallback/reconexão; Push em mais aparelhos, incluindo Safari/iPhone e aparência física do badge. Agenda/PDF da mesa, consultas no Muse e Push automático no Android têm evidência registrada. Outros procedimentos administrativos e conferências técnicas têm seus limites descritos em [VALIDACAO](VALIDACAO.md).
