# Operação

Deploy, migrations e crons afetam dinheiro real. Confirme o ambiente antes de cada passo.

## Deploy

O deploy é feito pela CLI da Vercel, **não** pelo push no GitHub:

```bash
git branch --show-current
git status --short
npx vercel deploy --prod --yes
```

- O comando envia o **diretório de trabalho**, inclusive o que não foi commitado. Commite antes, para que o repositório continue refletindo a produção.
- `.vercelignore` define o que fica de fora do envio. Mantenha nele qualquer arquivo sensível que exista na pasta.
- O deploy **não** aplica migrations.

### Ordem segura

1. Rodar os testes e o build.
2. Aplicar a migration, se ela só acrescentar colunas ou tabelas.
3. Fazer o deploy.
4. Conferir o site, `/admin/crons` e uma cobrança de teste.

Para migrations que removem algo, faça o deploy primeiro: o código antigo ainda usa o que será removido.

## Migrations

```bash
DATABASE_URL='...' npx tsx scripts/run-migration.ts migrations/<arquivo>.sql
```

O arquivo roda em uma transação: aplica tudo ou nada.

Ao criar uma migration (à mão; `pnpm db:generate` não é confiável, pois os snapshots param no 0012):

1. Escreva SQL idempotente (`IF NOT EXISTS`, `ON CONFLICT DO NOTHING`).
2. Adicione a entrada em `migrations/meta/_journal.json`, com `when` maior que o da última.
3. **Commite o `.sql` junto com o índice.** Se o índice citar um arquivo ausente, nenhum banco novo consegue migrar.

Três arquivos (`0011_api_keys`, `0012_api_apps_redesign` e `0013_api_request_logs`) existem fora do índice e não são aplicados pelo Drizzle.

Em banco local, use `npx drizzle-kit migrate`; `pnpm db:migrate` exige SSL.

## Crons

O agendamento fica na AWS: EventBridge Scheduler chama uma Lambda, que faz `POST` em `/api/cron/<job>` com o `CRON_SECRET`.

| Job | Frequência (UTC) | Função |
|---|---|---|
| `temp-pix-key-maintenance` | 1 min | Pool de chaves temporárias da Asaas |
| `efi-pix-key-maintenance` | 1 min | Pool de chaves temporárias da Efí |
| `cobranca-reminders` | 5 min | Lembretes de cobrança |
| `flow-jobs` | 5 min | Etapas pendentes dos fluxos |
| `broadcast-whatsapp` | 5 min | Envio em massa por WhatsApp |
| `broadcast-email` | 5 min | Envio em massa por e-mail |
| `card-balance-release` | de hora em hora | Libera saldo de cartão |
| `deliver-webhooks` | 00:00 | Entrega webhooks pendentes e limpa histórico |
| `liberar-comissoes` | 03:00 | Libera comissões de afiliados |
| `funnel-jobs` | 06:00 | Tarefas dos funis |
| `boleto-reminders` | 09:00 | Lembretes de boleto |

Provisionar ou atualizar:

```bash
CRON_SECRET='...' ./scripts/aws-crons.sh
```

### Criar um cron

1. Crie `src/routes/api/cron/<job>.ts` usando `cronHandler`, exportando GET e POST.
2. Adicione o job em `JOBS`, em `scripts/aws-crons.sh`, e execute o script.
3. Adicione o intervalo em `CRON_INTERVALO_MIN`, em `src/services/cron-monitor.ts`. Sem isso, o atraso não é detectado.

### Monitorar

`/admin/crons` mostra cada job como em dia, atrasado, falhando ou nunca executado. Um job que responde HTTP 200 com `ok: false` conta como falha.

Vercel Cron e QStash já foram usados e abandonados. Os motivos estão no `CLAUDE.md`.

### Trocar o `CRON_SECRET`

O valor precisa ser igual na Vercel e na Lambda. Troque nos dois e faça um novo deploy; até lá os jobs recebem 401.

## Diagnóstico

| Sintoma | Onde olhar |
|---|---|
| Venda no cartão não aparece no extrato | É esperado até a liberação. Veja `/admin/vendas-cartao` e o cron `card-balance-release` |
| Erro 500 em várias telas após deploy | Migration não aplicada |
| Todos os crons com 401 | `CRON_SECRET` diferente entre Vercel e Lambda, ou falta de novo deploy |
| Saque recusado com saldo na conta | O saldo está em outra carteira |
| Integrador não recebeu webhook | Tabela `webhook_deliveries`, colunas `attempts` e `last_error` |
| Chave temporária indisponível | [Runbook](runbook-chave-pix-temporaria.md) |
| WhatsApp não envia | `/health` do `whatsapp-service` e o status da sessão |

O runbook da chave temporária ainda cita o QStash no passo de agendamento. Hoje, verifique em `/admin/crons`.

## Modo manutenção

Em `/admin/configuracoes`. Bloqueia visitantes e usuários; administradores continuam entrando para poder desligá-lo.

## Estorno manual

Para contestação feita direto no banco do comprador, use "Remover saldo" em `/admin/vendas-cartao` ou `/admin/transacoes`. A operação é idempotente e pode deixar o saldo do vendedor negativo.

## Segredos

- Nunca coloque senha, certificado, seed ou lista de clientes no Git.
- Certificados `.pfx` e `.p12` entram como base64 na variável de ambiente ou em `/admin/integracoes`.
- Se um segredo for commitado, apagar o arquivo não basta: ele continua no histórico. Troque o segredo.
- Trocar `TOKEN_ENC_KEY` ou `APP_ENCRYPTION_KEY` torna ilegível o que já foi cifrado com o valor anterior.
