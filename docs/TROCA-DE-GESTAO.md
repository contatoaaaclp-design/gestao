# Troca de gestão

Revisado em 28/12/2026 contra a versão publicada `e367967`. Procedimento para administradores da mesa, em Configurações → Troca de gestão. Há testes automatizados; não há registro de passagem anual executada/homologada em produção. [Evidências e conferências](VALIDACAO.md).

## Preparar

Conferir com as duas gestões o ano de origem e o seguinte, as contas que sairão, os nomes/e-mails institucionais de destino e se itens em aberto devem ser carregados. O plano fica salvo e é retomado selecionando o mesmo ano; só uma passagem pode ficar ativa por vez. As seis etapas são executadas em ordem, uma por vez. Em lotes grandes, repetir “Executar / continuar” até concluir a etapa. Fechar a tela não perde o progresso. Cada etapa concluída registra UID de quem a concluiu e data/hora; a tela resolve o nome pelo cadastro preservado.

A conta que conduz a passagem deve permanecer ativa, preferencialmente `contato.aaaclp@gmail.com`; não é possível selecioná-la para suspensão. Ao reutilizar contas institucionais, fazer a troca de responsáveis, recuperação, segundo fator e sessões diretamente nos provedores. Suspender um cadastro no Farol impede acesso pelo app e regras Firestore, preservando registros; não exclui a identidade Firebase Auth nem revoga sessões Google em outros serviços.

## Executar o checklist

1. **Backup completo:** solicitar e aguardar o cron terminar. Uma cópia incompleta não libera a etapa. Baixar em Dados e arquivos, guardar no Drive institucional e conferir com [BACKUP-E-RESTAURACAO.md](BACKUP-E-RESTAURACAO.md). Evitar alterações durante a coleta. Anexos binários e Auth precisam de procedimento próprio.
2. **Revogar todos os tokens Muse:** executar os lotes até concluir. A criação de novos tokens fica bloqueada enquanto a passagem estiver ativa. A nova gestão terá de autorizar explicitamente os quadros em novos tokens após concluir, conforme os perfis atuais da [API 1.4.0](CONECTOR-MUSE.md). A documentação atualizada não amplia tokens antigos.
3. **Suspender as contas selecionadas:** cadastros ficam inativos, preservando autoria, comentários e histórico. A conta executora permanece ativa para não perder a administração no meio do procedimento. Conferir a lista antes de iniciar o plano.
4. **Convidar a nova mesa e diretorias:** criar os convites salvos no plano, com perfis e equipes correspondentes. Por padrão são as seis contas institucionais já cadastradas. Convites valem sete dias; o Farol não envia e-mail. Compartilhar o endereço do app. Se a conta institucional estava suspensa, um convite desta passagem permite reativação no login, com novo perfil/equipe. Se já está ativa, conferir os responsáveis e segurança no Google. Convites expirados podem ser recriados em Equipe.
5. **Arquivar os quadros do ano de origem:** ficam fora da navegação principal e permanentemente em modo de leitura pela interface e servidor. Consultar em Dados e arquivos → Quadros arquivados → Consultar. Permissões anteriores continuam valendo, inclusive Financeiro exclusivo da mesa. Formulários públicos são desativados. Não há botão para desarquivar quadros encerrados pela passagem.
6. **Clonar a estrutura para o próximo ano:** copiar grupos, colunas e permissões para IDs `marine-ANO-…`, com remapeamento das relações entre quadros incluídos. Nunca copiar itens concluídos, excluídos ou arquivados. A opção de copiar abertos preserva datas para revisão; limpa responsáveis suspensos, dependências e relações com itens antigos para não apontar a registros ausentes. Itens copiados guardam IDs de origem para rastreio, e não sobrescrevem itens já criados no destino em uma retomada. Sem essa opção, apenas estrutura. Datas de eventos são limpas para confirmação; nomes e espaço são atualizados para o ano novo. Modelos/recorrências não são copiados automaticamente ao novo ano; revisar antes de reativar. Não clonar índices operacionais sem suas fichas.

Os convites podem ser aceitos antes da conclusão: os mesmos escopos de mesa/diretoria dão acesso aos históricos permitidos. Em falha de lote, corrigir a causa e retomar o mesmo plano. Não iniciar outro plano para o mesmo ano nem editar documentos operacionais no console. Não existe desfazer automático das suspensões/arquivamento; manter a cópia de segurança e testar o procedimento em homologação antes de usar na gestão real.

## Conferência institucional obrigatória (manual)

Conferir e registrar evidência de cada serviço sob a conta institucional **contato.aaaclp@gmail.com**, nunca dependente de conta pessoal:

| Serviço | Conferir |
| --- | --- |
| Firebase / Google Cloud | Proprietários do projeto, conta de serviço, Auth Google, recuperação e regras; plano Spark |
| Cloudflare | Conta, membros administrativos, Worker, DNS, domínio e segredos; plano gratuito |
| Supabase | Organização/projeto, bucket privado, recuperação e segredos do servidor; plano gratuito |
| GitHub | Organização/repositório `contatoaaaclp-design/gestao`, administradores, segredos e ambientes Actions |
| Domínio aaaclp.com | Titularidade e acesso ao registrador, renovação, DNS e recuperação institucionais |
| Google / Drive | Responsáveis pelas seis contas, recuperação/segundo fator, diagnóstico em Integrações e cópia no Drive da Atlética; conferir conexões conforme [GOOGLE](GOOGLE.md) |

A aplicação não consegue comprovar titularidade de contas externas. Remover dependências de contas pessoais diretamente nesses serviços, com acesso institucional testado antes de remover o acesso anterior. Guardar credenciais e recuperação no cofre institucional, fora de Git, backups JSON e documentos públicos.

## Conferir depois

Entrar com mesa e cinco diretorias reais; confirmar convites, suspensão de uma conta de saída e preservação da autoria. Conferir leitura do arquivo histórico e recusa de escrita, novo Financeiro restrito, contagem dos quadros e itens em aberto, revisão de responsáveis/datas e criação dos novos tokens Muse. Repetir um lote para verificar que não duplica itens. Conferir também preferências de e-mail e aparelhos Push das contas reutilizadas: desativar inscrições de pessoas/aparelhos que saíram, sem supor que revogar Muse revogue o Google ou o navegador. [Notificações](NOTIFICACOES.md) e [e-mail](EMAIL.md). Registrar evidências em [VALIDACAO](VALIDACAO.md) sem declarar produção validada antes da conferência.
