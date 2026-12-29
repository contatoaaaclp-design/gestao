# Backup e restauração

Revisado em 28/12/2026 contra a versão publicada `e367967`. Uso diário: [manual](GUIA-DO-GESTAO.md); resultado dos testes e limites reais: [VALIDACAO](VALIDACAO.md).

## Rotina da mesa

Em Configurações → Dados e arquivos → Backup mensal da Atlética, a mesa pode gerar uma cópia, acompanhar o processamento e baixar as três últimas cópias completas, com data e tamanho. Há aviso se não existir cópia ou se a última tiver mais de 35 dias. Guardar também no Drive institucional da Atlética.

O cron já existente processa uma página de 100 registros a cada oito minutos. A primeira execução de cada mês em São Paulo inicia uma cópia; falhas retomam a página pendente. A solicitação manual usa a mesma fila. Uma cópia só aparece depois de concluída; durante a execução, a versão anterior continua disponível. A duração depende das páginas de todas as fontes, inclusive coleções vazias: hoje são 22 coleções por quadro e 12 fontes globais. Com 12 quadros e uma página por fonte, são 276 páginas mais a finalização, aproximadamente 37 horas sem falhas; páginas adicionais ou novas tentativas aumentam esse tempo. Não é um prazo garantido. O JSON representa o intervalo de coleta, não uma transação instantânea: evitar alterações durante uma cópia destinada à passagem de gestão.

O arquivo contém quadros (incluindo arquivados e permissões), itens, comentários, atividades, automações, documentos, metadados de anexos, modelos/recorrências, visualizações salvas, lançamentos e previsões financeiras, fichas operacionais, propostas, membros, equipes e dados protegidos da migração/organização. Senhas, tokens, chaves de formulário, inscrições Push e credenciais são removidos. Visualizações pessoais ficam fora do backup manual de quadro de outro membro; a mesa pode incluí-las no backup institucional/administrativo. Firebase Auth e arquivos binários não são exportados: copiar os binários separadamente e conferir o acesso Google dos usuários no destino. Formulários precisam de novo link após restaurar. Tokens Muse devem ser recriados pela pessoa autorizada, respeitando o [contrato atual 1.4.0](CONECTOR-MUSE.md); propostas antigas devem ser conferidas e, se necessário, rejeitadas e recriadas. Reconectar as contas Google; vínculos restaurados não comprovam uma Agenda válida no destino. Contadores anuais de ofícios restaurados ficam bloqueados até nova conferência da mesa.

## Armazenamento e plano gratuito

Usa o bucket privado `gestao` do Supabase já existente, prefixo `backups/`, com os segredos `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` somente no Worker. Não criar políticas públicas nesse bucket. As regras Firestore não permitem acesso direto a `backups` ou `scheduler`; o servidor autoriza downloads exclusivamente para administradores da mesa. O cron alterna o backup com as outras rotinas, sem somar seus pedidos ao lote de automações.

Limite conservador de 10 MB por JSON; no máximo três cópias concluídas e uma em construção (até 40 MB). Ao ultrapassar esse limite, a tela exibe o erro e as cópias concluídas continuam disponíveis. A falha de tamanho pausa a fila, sem novas transferências automáticas. Usar a exportação manual paginada, guardar no Drive e revisar volume/cotas; uma solicitação manual reinicia a coleta após a revisão. Não há contratação ou upgrade automático. Conferir Storage, transferência, leituras Firestore e CPU real do Worker nos consoles gratuitos antes de ativar na produção. O download pela API não recebe cache do PWA.

## Restaurar em projeto vazio

1. Baixar uma cópia concluída e guardá-la no Drive da conta `contato.aaaclp@gmail.com`. Conferir data, tamanho e JSON antes de prosseguir. Fazer cópia separada dos binários de anexos.
2. Criar/selecionar um projeto Firebase institucional de destino **vazio**. Não usar as credenciais de produção. O script recusa destinos com quadros, membros, equipes, propostas, convites, tokens ou dados protegidos. Não há sobrescrita nem rollback automático; em falha parcial, recriar um destino vazio antes de repetir.
3. Instalar as dependências com Node compatível com `package.json`: `npm ci`.
4. Colocar o JSON da conta de serviço do **destino** fora do repositório e definir no PowerShell:

   ```powershell
   $env:GOOGLE_APPLICATION_CREDENTIALS = 'C:\segredos\firebase-destino.json'
   npx tsx scripts/restore.ts 'C:\backups\farol-backup.json' --apply
   ```

5. Publicar as regras e índices versionados no projeto de destino: `npx firebase-tools@14.22.0 deploy --only firestore:rules,firestore:indexes --project ID_DO_DESTINO`.
6. Configurar Firebase Auth/Google e conferir que os UIDs correspondem aos membros restaurados. Não recriar associações por e-mail indiscriminadamente. Copiar os arquivos para bucket privado no destino, preservando os caminhos presentes nos metadados. Reconfigurar os segredos do backend e URLs permitidas de autenticação.
7. Com contas reais da mesa e das cinco diretorias, conferir contagens, itens, comentários, histórico, propostas e permissões. Testar que uma diretoria não acessa Financeiro, backups ou outro quadro restrito. Baixar um anexo. Recriar os tokens Muse com autorização explícita de quadros e testar o contrato do conector.
8. Somente após essa conferência considerar mudança de domínio/backend. Registrar evidências em VALIDACAO.md. Nenhuma dessas etapas está declarada validada em produção.

## Verificação automatizada

`tests/backups.test.ts` gera a cópia pela rotina do cron com armazenamento simulado, percorre 205 itens, restaura em banco vazio e confere propostas, comentários, atividades e permissões. Cobre retenção, falha/retomada, autorização e exclusão de segredos. O teste REST existente de restauração roda com o emulador Firestore na suíte de regras; isso não substitui recuperação real entre projetos.
