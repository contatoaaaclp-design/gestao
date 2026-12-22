# Revisão do Dependabot e encerramento da hospedagem Vercel

Revisão em 22/12/2026 sobre `main` no commit `12066fc`. As alterações de interface ainda não commitadas na máquina de desenvolvimento foram preservadas em outro checkout e não fazem parte desta atualização.

## Falhas reais dos PRs #5 e #9

- [PR #5 / execução 50732184288](https://github.com/contatoaaaclp-design/gestao/actions/runs/50732184288): TypeScript `TS2769` em `vite.config.ts`. O objeto de `manualChunks` não é aceito pelo bundler do Vite 8.
- [PR #9 / execução 50732267576](https://github.com/contatoaaaclp-design/gestao/actions/runs/50732267576): `ERR_PACKAGE_PATH_NOT_EXPORTED`, porque o plugin React 6 importa `vite/internal`, indisponível no Vite 7.

Decisão: migrar Vite **8.4.4** e plugin React **6.3.1** juntos, com versões explícitas e lockfile. A configuração passa a usar `build.rolldownOptions` e uma função de separação dos pacotes Firebase, Yjs e Zod. O alvo de navegadores do Vite 7 é preservado explicitamente: Chrome/Edge 107, Firefox 104 e Safari 16. A [migração oficial do Vite](https://vite.dev/guide/migration) descreve a troca para Rolldown/Oxc e a mudança dos alvos padrão.

O Dependabot passa a agrupar `vite` e `@vitejs/plugin-react` para evitar novas atualizações isoladas. Não é necessário ignorar os majors porque a migração está contemplada nesta branch. Os PRs #5 e #9 só são encerrados como substituídos quando a atualização conjunta tiver CI aprovada.

## Demais atualizações

| PR original | Atualização incluída | CI original | Critério adicional nesta branch |
| --- | --- | --- | --- |
| #1 | download-artifact 4 → 8 | Aprovada | Download e comparação do artefato também no job `check`, sem depender do deploy |
| #2 | setup-node 4 → 7 | Aprovada | Execução das suítes em runner hospedado, mantendo Node 24 |
| #3 | setup-java 4 → 6 | Aprovada | Emulador Firestore e testes de regras com Java 21 |
| #4 | upload-artifact 4 → 7 | Aprovada | Upload e download pareados; conteúdo comparado com `dist` |
| #6 | vitest 4.1.12 → 5.1.2 | Aprovada | Repetir unitários e testes do emulador com Vite 8 |
| #7 | workers-types 4 → 5.20261216.1 | Aprovada | TypeScript e empacotamento do Worker sem publicação |
| #8 | lucide-react 0.562.0 → 1.94.0 | Aprovada | Build, e2e desktop/celular, axe e PWA |

Os Actions de artefatos também passam a ser agrupados no Dependabot. A CI instala com `npm ci`, sem ignorar peer dependencies. O job `check` sobe o artefato e o baixa com as novas versões, comparando o conteúdo. Os PRs originais tinham o job de deploy omitido, portanto a CI verde isolada do download-artifact não comprovava que seu passo de download fora executado.

Recomendação de merge condicionada ao `check` verde no commit exato desta atualização conjunta. Não foi alterado o contrato Muse, a configuração do Worker, o DNS ou o destino/condições do deploy Cloudflare. Este registro não declara validação de integrações com contas reais.

## Vercel: configuração removida, integração ainda externa

Conferidos os arquivos versionados e o conteúdo do repositório: não há `vercel.json`, `.vercel`, adaptador ou workflow Vercel após `12066fc`. Não foi criado um novo arquivo Vercel para tentar desligar uma integração que existe no painel.

O responsável pela equipe institucional **aaaclp** deve abrir:

1. [Projeto gestao → Settings → Git](https://vercel.com/aaaclp/gestao/settings/git).
2. Em **Connected Git Repository**, selecionar **Disconnect**.
3. Confirmar a desconexão do repositório `contatoaaaclp-design/gestao`.

Esse é o [procedimento oficial da Vercel](https://vercel.com/docs/project-configuration/git-settings#disconnect-your-git-repository) para interromper a ligação que cria os previews a cada push/PR. Não exige mudança de DNS, exclusão do projeto ou alteração da Cloudflare. A desconexão no painel não foi executada nesta revisão; novos previews e avisos continuam possíveis enquanto essa etapa estiver pendente.

## Registros de publicação

Os PRs #10 e #11 registravam duas publicações bem-sucedidas diferentes. O #11 foi atualizado para conter **8054c91 às 09:14:14 UTC** e **12066fc às 09:22:38 UTC**, nesta ordem. O #10 foi fechado como consolidado no #11; o #11 permanece como único caminho aberto para esses dois registros.

## Evidências

Os logs completos de cada suíte e do teste de transporte de artefato ficam na execução de CI vinculada ao PR desta branch. O resultado local e a conferência HTTP final são descritos no PR ao concluir a revisão. A verificação pública de `/`, `/api/v1/status` e `/api/v1/version` comprova disponibilidade e identificação da publicação, sem equivaler à validação funcional completa de produção.
