# UltraPay / LaranjaPay

Gateway de pagamentos brasileiro: Pix, boleto e cartão de crédito, com links de pagamento, cobranças por e-mail e WhatsApp, funis de venda no Telegram, programa de afiliados, API pública e painel administrativo.

- **Produção:** [laranja.site](https://www.laranja.site)
- **Documentação da API:** `/docs` no próprio site
- **MCP com a documentação da API:** `https://mcp.laranja.site/mcp`

> **Sobre os nomes.** `ultrapay` é o nome interno (pasta, `package.json`, cookie de sessão). **LaranjaPay** é a marca que o cliente vê. `ultracash` é o nome do projeto na Vercel. São o mesmo sistema.

## Documentação

| Documento | Conteúdo |
|---|---|
| [LLM.txt](LLM.txt) | Guia completo para IAs que forem trabalhar no projeto |
| [infra/README.md](infra/README.md) | Proxy, Nginx, WhatsApp e backup fora da Vercel |
| [docs/ARQUITETURA.md](docs/ARQUITETURA.md) | Camadas, ledger, carteiras, taxas, fluxos de Pix, boleto e cartão, segurança |
| [docs/API.md](docs/API.md) | API pública v2: autenticação, endpoints, assinatura, webhooks |
| [docs/OPERACAO.md](docs/OPERACAO.md) | Deploy, migrations, crons, monitoramento, diagnóstico |
| [.env.example](.env.example) | Todas as variáveis de ambiente, comentadas |
| [CLAUDE.md](CLAUDE.md) | Histórico de decisões por feature |
| [whatsapp-service/README.md](whatsapp-service/README.md) | Serviço de sessões WhatsApp |
| [docs/runbook-chave-pix-temporaria.md](docs/runbook-chave-pix-temporaria.md) | Runbook da chave Pix temporária |
| [docs/superpowers/](docs/superpowers) | Specs e planos de implementação |

## O que o sistema faz

**Para o vendedor (`/app`)**

- Receber por Pix (QR Code e chave temporária), boleto e cartão.
- Enviar Pix, sacar, configurar saque automático e transferir entre contas.
- Criar produtos e links de pagamento com planos, cupons, order bump e checkout personalizado.
- Cobrar por e-mail e WhatsApp, com lembretes automáticos.
- Montar funis e fluxos visuais para bots do Telegram.
- Acompanhar extrato, relatórios, vendas no cartão e saldo a liberar.
- Criar aplicativos de API, consultar chave Pix, simular taxas e validar documentos.
- Participar do programa de afiliados.

**Para o administrador (`/admin`)**

- Métricas, transações, tesouraria e relatórios.
- Usuários, taxas globais e individuais, estorno manual e acesso de suporte à conta do usuário.
- Credenciais dos provedores, monitoramento de crons, auditoria e modo manutenção.
- Avisos e envio em massa por e-mail e WhatsApp.

## Stack

| Área | Tecnologia |
|---|---|
| Aplicação | React 19, TanStack Start e TanStack Router, TypeScript |
| Interface | Tailwind CSS 4, Radix UI, Framer Motion, Recharts |
| Banco | PostgreSQL com Drizzle ORM |
| Sessão e senha | iron-session, Argon2id (hash-wasm), TOTP |
| Testes | Vitest com Postgres real |
| Build e deploy | Vite, Nitro (preset Vercel) |
| Agendamento | AWS EventBridge Scheduler e Lambda |
| Pagamentos | OnlyUp, GGPix, Asaas, Efí |
| Verificação de identidade | Didit |

## Rodando localmente

Requisitos: Node 22 ou superior, pnpm 10 e PostgreSQL.

```bash
# 1. Dependências
pnpm install

# 2. Banco de desenvolvimento
createdb ultrapay_dev

# 3. Variáveis de ambiente
cp .env.example .env.local
# edite .env.local: DATABASE_URL e os segredos marcados como obrigatórios

# 4. Tabelas
DATABASE_URL='postgres://usuario@localhost:5432/ultrapay_dev' npx drizzle-kit migrate

# 5. Usuário de teste, já verificado (opcional)
npx tsx scripts/create-dev-user.ts

# 6. Servidor
pnpm dev
```

**Atenções:**

- Não use `pnpm db:migrate` em banco local. O script força SSL e falha em um Postgres sem TLS.
- Confira o `DATABASE_URL` do `.env.local` antes do passo 5: o script grava no banco que estiver configurado ali.
- O passo 5 mostra um erro de envio do e-mail de boas-vindas. Ele não impede a criação do usuário.
- Para usar o painel admin, promova o usuário no banco local: `update users set role = 'admin' where email = '...';`

## Scripts

| Comando | O que faz |
|---|---|
| `pnpm dev` | Servidor de desenvolvimento |
| `pnpm build` | Build de produção (saída para a Vercel) |
| `pnpm test` | Suíte completa |
| `pnpm test:watch` | Testes em modo contínuo |
| `pnpm lint` | ESLint |

Scripts operacionais em `scripts/`:

| Arquivo | O que faz |
|---|---|
| `run-migration.ts` | Aplica um arquivo de migration em transação |
| `aws-crons.sh` | Provisiona os crons na AWS (idempotente) |
| `audit-cartao.ts` | Diagnóstico de vendas no cartão, só leitura |
| `setup-admin.ts` | Aplica migrations e promove um usuário a admin |
| `create-dev-user.ts` | Cria o usuário de teste local |
| `recover-0007.ts` | Recuperação pontual da migration 0007 |

## Testes

Os testes usam um Postgres real. Crie um banco só para isso e um `.env.test`:

```bash
createdb ultrapay_test
echo "DATABASE_URL_TEST=postgres://usuario@localhost:5432/ultrapay_test" > .env.test
pnpm test
```

> ⚠️ A suíte executa `TRUNCATE` em quase todas as tabelas. **Nunca** aponte `DATABASE_URL_TEST` para um banco com dados que importam.

A suíte roda em série e leva vários minutos. Para dividir em partes simultâneas, use `npx vitest run --shard=1/4` com **um banco diferente por parte**.

### Estado conhecido em 23/12/2026

- Build de produção: passa.
- Testes: 1987 de 2019 passam. As 32 falhas estão em 15 arquivos.
- TypeScript: 24 erros, todos em arquivos de teste.
- ESLint: cerca de 27,8 mil problemas, quase todos corrigíveis automaticamente com `--fix`.

As falhas foram medidas em um ambiente limpo, só com `DATABASE_URL_TEST` definida; parte delas pode vir de variáveis ausentes. As causas ainda não foram investigadas.

## Estrutura do repositório

```
src/
  routes/           Páginas e endpoints HTTP (roteamento por arquivo)
    app.*           Painel do vendedor
    admin.*         Painel administrativo
    api/v2/         API pública e API do app mobile
    api/webhook/    Entrada de eventos dos provedores
    api/cron/       Jobs agendados
  services/         Regras de negócio e acesso ao banco
  domain/           Lógica pura: taxas, dinheiro, CPF, Pix, cupons
  lib/
    api/            Server functions chamadas pela interface
    payments/       Adapters dos provedores de pagamento
    server/         Utilitários só de servidor (crons, rate limit)
  db/schema/        Tabelas do Drizzle
  components/       Componentes de interface
  painel/           Interface do painel do vendedor
  landing/          Página inicial
migrations/         SQL versionado e índice em meta/_journal.json
scripts/            Operação e manutenção
tools/              Ferramentas avulsas, fora do build
infra/              Configuração dos servidores fora da Vercel
whatsapp-service/   Serviço Node separado para sessões WhatsApp
siteclonaddo/       Estudo de front-end independente do gateway
docs/               Documentação
```

## Segurança

- Segredos ficam em variáveis de ambiente ou cifrados no banco, nunca no repositório.
- `.env*`, `*.pem`, `carteira-*.json` e listas de clientes estão no `.gitignore`. Não os remova de lá.
- Antes de cada commit, confira o `git status`. Este projeto movimenta dinheiro real.

Projeto privado. Todos os direitos reservados.
