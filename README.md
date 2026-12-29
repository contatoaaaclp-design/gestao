# Farol

Sistema interno da AAACLP para a Gestão Marine 2027: quadros e demandas, propostas Muse, Agenda/Drive, arquivos privados e operação da mesa/diretorias. Interface em português com Firebase Authentication/Firestore, Cloudflare Workers e Supabase privado, na infraestrutura gratuita existente.

**Acesse [Farol](https://farol.aaaclp.com/app)**. Comece pelo **[manual oficial](docs/GUIA-DO-GESTAO.md)**; o **[índice da documentação](docs/README.md)** aponta a referência de cada assunto.

![Prévia ilustrativa do Farol](docs/preview.png)

## Executar localmente

Use Node.js 24.12.0 ou superior, conforme `package.json` (`.nvmrc` fixa 24.12.0; CI usa Node 24):

```powershell
npm ci
npm run dev
```

Abra `http://127.0.0.1:5173/demo`. A demonstração salva exemplos apenas no navegador e não comprova integrações externas. Para `/app`, configure Firebase/segredos e inicie também `npm run worker:dev` conforme [DESENVOLVIMENTO](docs/DESENVOLVIMENTO.md). Vite encaminha `/api` e `/forms` ao Worker local; iniciar o Worker não isola o banco automaticamente.

## Verificar e publicar

```powershell
npm test
npm run build
npm run check:worker
```

A [referência de desenvolvimento](docs/DESENVOLVIMENTO.md) contém requisitos e comandos de E2E, regras Firestore, acessibilidade e PWA. O [procedimento de deploy](docs/DEPLOY.md) descreve o pipeline de `main`, que publica o artefato verificado após todos os checks. PR documental executa o check; push exclusivamente documental não faz outra publicação.

O [estado atual](docs/STATUS.md) identifica a versão no ar; a [validação](docs/VALIDACAO.md) distingue testes, provedores reais e conferências pendentes. API Muse 1.4.0: [contrato e autorização](docs/CONECTOR-MUSE.md). Configuração e segredos: [Cloudflare + Firebase](docs/CONFIGURAR-CLOUDFLARE-FIREBASE.md). Continuidade: [backup](docs/BACKUP-E-RESTAURACAO.md) e [troca de gestão](docs/TROCA-DE-GESTAO.md).

Importadores e manutenção de dados estão em DESENVOLVIMENTO; não são passos de acesso ao sistema. Decisões anteriores ficam no [histórico](docs/historico/README.md), sem substituir o manual vigente. Nenhum plano pago novo é necessário; as cotas dos provedores continuam se aplicando.
