# API, integrações e produtividade — 28/12/2026

Implementação sobre a main `510eb70`. Este documento distingue implementação, testes locais e homologação com provedores reais. O registro desta entrega em VALIDACAO informa o resultado final das verificações. Não há contratação de serviço ou mudança de plano.

## Muse e API 1.4.0

Atualize o documento do Custom Connector para descobrir as operações novas. Escopos existentes não são ampliados. Consulta de contexto e busca exigem `read`; execução de lotes e gravação textual exigem `write`. Credenciais de diretoria que usam propostas permanecem nesse modo. Aprovação de proposta, credenciais e ações Google continuam exigindo sessão humana.

- `POST /connector/boards/{boardId}/items/batch` e a equivalente humana sem `/connector`: até 20 itens distintos, `operationId` UUID, `items: [{itemId, updatedAt}]`, `patch` e `apply`. A prévia (`apply: false`, padrão) não grava. A confirmação executa cada item separadamente, com resultado `ready`, `applied` ou `failed`, antes/depois e indicação de possível atualização da Agenda. Não há transação única do lote. A mesma operação/corpo recupera sucessos anteriores sem repetir automações/avisos. Corpo diferente exige novo ID; item alterado exige nova prévia. Não aceita exclusão, alteração de estrutura ou transferência de diretoria. Para transferências, preserve propostas e confirmação do destino. Datas das dependências não são reprogramadas em lote.
- `GET /connector/boards/{boardId}/search?q=...`: título, descrição e valores, com filtros exatos opcionais de status, pessoa e diretoria. Até 50 registros inspecionados por página; siga `nextPageToken` inclusive quando a página vier vazia. A busca normaliza acentos. É uma consulta limitada por quadro, não um índice de texto integral nem uma varredura global automática.
- `GET /connector/boards/{boardId}/items/{itemId}/context`: demanda com situação da Agenda, até 10 comentários recentes e 20 dependências. `comments.nextPageToken` alimenta `commentsCursor`; `dependenciesTruncated` explicita o limite. Não exporta registros operacionais gerenciados nem identificadores privados do autor do comentário.
- `GET` e `PUT /connector/boards/{boardId}/documents/{documentId}/text`: título e texto UTF-8, aceitando Markdown literal. A gravação mantém o formato Yjs do editor existente. Documento existente exige `If-Match` com `updatedAt`; conflito não substitui o texto. Não renderiza HTML. A rota anterior de Yjs continua disponível.
- Erros JSON mantêm `error` e acrescentam `code`, `requestId`, `action` e `retryable`. Validação mantém `details`. Respostas da API incluem `X-Request-Id`; 429/503 incluem `Retry-After`. Falha interna não revela mensagens de exceção. `retryable` caracteriza falha temporária, não dispensa ID/chave estável para repetir uma escrita.
- OpenAPI documenta os novos resultados, erros e campos de horário. Contratos legados mantêm compatibilidade; ainda há objetos genéricos em partes do catálogo antigo. O controle `If-Match` continua opcional em rotas antigas que já tinham esse contrato e obrigatório nas novas substituições textuais e na edição de propostas.
- Versões de quadro/item passam a avançar pelo menos um milissegundo mesmo com gravações no mesmo instante, evitando que duas versões compartilhem o mesmo `updatedAt`.

No lote, `hasMore: true` e linhas `pending` indicam trabalho restante. A API grava no máximo um item por chamada; repita o mesmo corpo/operationId até `hasMore: false`. A interface faz essa continuação automaticamente e mostra o progresso. Isso mantém margem para validação e auditoria dentro dos [limites de subrequisições do Workers Free](https://developers.cloudflare.com/workers/platform/limits/), sem contratar fila ou plano novo. Vínculos Google alterados pelo lote ficam para o scanner existente, sem segurar a resposta em chamadas externas por item.

## Google

- Configurações → Integrações → Contas institucionais: consulta administrativa explícita das seis contas. Mostra conta ativa, escopos de Agenda/Drive, reconexão, última sincronização, erro e próxima tentativa registrados. Não devolve tokens nem testa o consentimento no Google em tempo real.
- Pendências da Agenda no quadro: consulta paginada de vínculos pendentes, erros e fallback para a mesa, com abertura da demanda e tentativa manual quando permitida. Página vazia não significa conclusão se ainda houver cursor.
- A seleção da tabela oferece envio à Agenda com prévia dos nomes, datas e destinos pretendidos, limitado aos primeiros 20 selecionados. As validações existentes recusam itens sem data, concluídos ou sem permissão.
- Itens aceitam `eventStartAt`/`eventEndAt` em ISO com offset e `eventTimeZone` IANA. A tela interpreta início/fim no fuso do aparelho e salva instantes explícitos. É necessário informar ambos, com fim posterior e duração de até 31 dias. Sem horários permanece o evento de dia inteiro. Alterar o prazo não desloca horários explícitos; altere os horários quando necessário.
- Eventos enviados contêm link de retorno ao item, diretoria e próximo passo. Migração continua removendo o evento anterior antes de criar o novo e respeita consentimentos e fallback existentes.
- Exportação de atas oferece PDF com cabeçalho AAACLP/Farol e paginação, ou o TXT anterior. Exige confirmação da mesa e gestão de destino. Metadados fixados pela versão do item tornam o PDF determinístico para repetir uma tentativa sem duplicar no Drive. Nenhuma API Docs ou escopo adicional foi habilitado.

A sincronização segue o scanner limitado existente e as tentativas imediatas de vínculos alterados; esta entrega não cria uma fila externa nem promete latência fixa. Documentos nativos Google, sincronização Google → Farol e escolha de pastas externas continuam fora do fluxo atual.

## Trabalho diário

- Ctrl/Cmd + K abre comandos para navegar, buscar e criar um item no quadro atual.
- Modo compacto/confortável é uma preferência local. A identidade roxa foi preservada.
- Visualizações nomeadas incluem tipo, busca, filtros de status/pessoa/categorias, ordenação e agrupamento. Em produção são salvas no servidor e reaparecem em outros aparelhos; pessoais só aparecem para seu autor, compartilhadas exigem permissão de gestão do quadro. A demonstração guarda no navegador. Incluídas no backup de quadro.
- Cartões são uma visão alternativa para celular ou desktop. A tabela continua disponível. Tab navega por controles e Alt + ↑/↓ muda de linha na mesma coluna.
- Detalhes abrem em painel lateral, com anterior/próximo em ordem estável. Navegação fica bloqueada enquanto houver rascunho, comentário ou cronômetro em aberto.
- Edição em lote exige prévia na interface e mostra resultado por item. Desfazer vale para o lote ainda aberto e só reverte no servidor itens cuja versão não mudou depois. Em resposta recuperada por idempotência pode não haver versão para desfazer; a API não declara que todo lote é reversível. Regras de permissão e novas automações continuam sendo aplicadas na reversão.

Visualizações pessoais não são exportadas para outros membros pelo backup manual do quadro. A mesa pode incluí-las no backup administrativo/institucional, assim como os demais dados administrativos de recuperação.

## Push

Até cinco inscrições por conta, mantidas no documento privado já existente. O navegador usa um identificador local sem e-mail. Ativar novo aparelho preserva os demais; desativar remove somente a inscrição correspondente. Registros antigos são migrados ao cadastrar um novo aparelho. Cada inscrição tem seu resultado e tentativas; nova rodada não reenvia para inscrições já aceitas. Isso reduz repetições, mas não constitui garantia de entrega exatamente uma vez após falha de transporte/processo.

Configurações permite escolher propostas e prazos/outros avisos, para todos os aparelhos da conta. Silenciar Push não remove a caixa de entrada. O diagnóstico consulta a primeira página dos últimos 20 avisos, respeita acesso atual aos quadros e não devolve endpoints ou chaves. Aceite do provedor não comprova exibição no aparelho. Convite, permissão por gesto, VAPID e frequência do agendador foram preservados.

## Homologação real e pendências

O usuário forneceu uma credencial local fora do repositório, validada com acesso real de leitura ao Firebase em 28/12/2026. A consulta inicial registrou seis contas institucionais ativas com escopos de Agenda/Drive e sem marca de reconexão ou erro. Havia última sincronização de Agenda registrada para Mesa, Esportes, Marketing e Produtos; não para Eventos/Sociocultural. Drive tinha última sincronização registrada somente para Mesa. Esses estados iniciais vêm do Firestore, sem consulta ao Google em tempo real. A tentativa de acessar o navegador conectado retornou indisponibilidade do canal nativo.

Após a publicação de `964fcdd`, passaram 29 requisições autenticadas de homologação do conector, usando credencial gerada pelo usuário e limitada ao quadro Atas. O ciclo real da Agenda da Mesa foi aprovado: envio pela sessão humana, atualização pelo conector com horário/fuso e remoção do evento aceita pela integração sem erro. O usuário também exportou e inspecionou um PDF institucional em Gestão 2027 e informou ter removido somente esse arquivo para a lixeira do Drive. A API confirmou o vínculo PDF; os três itens e o documento descartáveis foram removidos pelo conector, preservando auditoria/lixeira. O usuário confirmou ainda que o teste de consultas dentro do Muse passou, após o roteiro de atualização do OpenAPI, permissões e busca/contexto. Essa execução no aplicativo foi confirmada pelo usuário, sem observação direta pelo agente. Nenhuma conexão ou permissão OAuth foi alterada. Evidências e limites da comprovação em [VALIDACAO](VALIDACAO.md).

Checklist complementar (Agenda/PDF da Mesa e consultas no Muse já conferidos; por decisão do usuário, a credencial temporária “Homologação PR51” foi mantida com escopo e validade originais):

1. Titulares conferem as seis contas e consentimentos na central. Ausência de erro registrado não comprova funcionamento real.
2. Mesa e diretoria usam uma demanda descartável, enviam dia inteiro e depois horário explícito, conferem link, atualização, conclusão e remoção.
3. Transferem Marketing → Produtos pelo fluxo existente e conferem remoção do evento anterior antes da criação no destino; testam reconexão/fallback com os titulares.
4. Exportam ata descartável em PDF/TXT, conferem conteúdo, proprietário e pasta. Removem manualmente os arquivos de teste.
5. Muse atualiza OpenAPI, consulta permissões, busca/contexto, cria um documento de teste e verifica conflito; somente credencial autorizada a escrita executa lote descartável.
6. Registram celular e computador, conferem recebimento nos dois e desativam um sem perder o outro. Safari/iPhone e aparência física do badge precisam dos aparelhos reais.

## Dependências revisadas

Os PRs abertos foram consultados no GitHub. #38 atualiza Vite/plugin React; #39 tipos do Workers; #40 ícones; #41 Wrangler. Devem ser aplicados em atualização separada com regressão de build/runtime. #35 inclui salto de TypeScript 5 → 7 e tipos Node 22 → 26: tratar como migração do compilador, alinhando tipos ao runtime Node 24 suportado antes de mesclar. Não houve merge nem mudança de dependência nesta implementação. A auditoria local das dependências de produção não encontrou vulnerabilidades conhecidas na consulta desta entrega.
