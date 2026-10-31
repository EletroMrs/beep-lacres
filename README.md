# Controle de Lacres

Sistema de rastreabilidade de ordens de produção e carregamento, com interface responsiva para computador, tablet e coletor.

## Recursos

- Visão geral pública por fases e modo TV.
- Acesso individual por usuário, senha e perfil; administração de usuários e cadastros.
- Cadastro de seis lacres únicos por ordem, seleção de cor e conferência por teclado, leitor ou câmera compatível.
- Checklist e validade de higienização calculada em três meses de calendário.
- Liberação da liderança e controle do LOTO.
- Carregamento com início, pausas, retomadas e conclusão por operadores diferentes.
- Etapa final de motorista e portaria: nome/RG e nova leitura dos três lacres inferiores.
- Histórico, auditoria com responsáveis e horários, relatório A4 para impressão/PDF e exportação CSV.

## Tecnologias

React, TypeScript, TanStack Start/Router, Vite e Tailwind. API em Hono/Cloudflare Workers e banco PostgreSQL no Supabase. A interface se comunica com a API; a chave de serviço do banco permanece exclusivamente no servidor.

## Executar localmente

Requisitos: Node.js e npm compatíveis com as dependências do projeto.

1. Instale as dependências:

   ```sh
   npm ci
   npm ci --prefix api
   ```

2. Copie `.env.example` para `.env.development.local` e `api/.dev.vars.example` para `api/.dev.vars`. Preencha a URL do Supabase, a chave de serviço e a senha mestra apenas no arquivo local da API.
3. Em um terminal, execute a API:

   ```sh
   cd api
   npm run dev
   ```

4. Em outro terminal, na raiz do projeto, inicie a interface:

   ```sh
   npm run dev -- --port 8081
   ```

Acesse http://localhost:8081. A API local utiliza a porta 8787.

## Banco de dados

As migrações estão em `supabase/migrations/`, em ordem cronológica. O banco já utilizado por esta aplicação recebeu essas migrações. Ao preparar um banco novo, aplique-as uma única vez, na sequência, e configure as variáveis da API para o projeto correspondente. Não reaplique migrações diretamente sobre o banco existente.

## Verificação

```sh
npx tsc --noEmit
npm run typecheck --prefix api
node --test api/tests/dates.test.mjs api/tests/order-cache.test.mjs
npm run build
```

O teste de integração `python3 api/tests/workflow.py` utiliza a API local e o Supabase configurado; cria e remove apenas seus próprios registros temporários. Requer as configurações locais e a conta administrativa de teste indicada no script.

## Documentação

- [Fluxo operacional, perfis e regras](docs/WORKFLOW.md)
- [API, ambiente e publicação](api/README.md)
- [Responsividade e verificações](docs/PERFORMANCE.md)

Os arquivos com credenciais, dependências e resultados de compilação ficam fora do Git. Subir este código no GitHub não publica a aplicação nem transfere os dados do Supabase.
