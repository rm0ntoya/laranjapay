# Campos Coletados no Checkout — Design

> Spec 1 de 4 da iniciativa "Checkout Completo". Demais specs (nesta ordem): customização visual do checkout, entrega digital + email, pagamento em cripto no checkout.

## Objetivo

Hoje o checkout público (`/pay/$slug`) só coleta nome do pagador, controlado por um único boolean `collectPayerName`. O criador do link precisa decidir, campo a campo, se coleta **nome**, **email** e **CPF**, e em qual nível: não coletar, coletar opcional, ou coletar obrigatório. CPF não é fixo obrigatório — é configurável como os outros.

## Modelo de dados

Em `payment_links` (`src/db/schema/payment-links.ts`), substituir a coluna `collect_payer_name` (boolean) por três colunas tri-state:

```ts
export const fieldMode = pgEnum('field_mode', ['off', 'optional', 'required']);

// em paymentLinks:
nameFieldMode: fieldMode('name_field_mode').notNull().default('required'),
emailFieldMode: fieldMode('email_field_mode').notNull().default('off'),
cpfFieldMode: fieldMode('cpf_field_mode').notNull().default('off'),
```

**Migração de dados:** `collect_payer_name = true` → `name_field_mode = 'required'` (preserva o comportamento atual, que já bloqueia o envio sem nome); `false` → `'off'`. `email_field_mode` e `cpf_field_mode` nascem `'off'` em todas as linhas existentes (campos novos, sem equivalente anterior).

Em `link_payments`, adicionar:

```ts
payerEmail: text('payer_email'),
payerCpf: text('payer_cpf'), // normalizado, só dígitos (via normalizeCPF)
```

## Regra de override automático

Quando o link tiver entrega digital configurada (spec 3, campo `delivery_type !== 'none'`, ainda não implementado nesta spec), `emailFieldMode` é forçado para `'required'` no momento de salvar o link, independente do valor escolhido pelo criador — sem email não há como entregar o conteúdo. Esta spec não implementa entrega digital, mas já isola essa regra em uma função pura `effectiveFieldModes(link)` em `src/domain/checkout-fields.ts`, para que a spec 3 só precise alimentar o novo campo sem tocar a lógica de validação.

## Validação

**CPF:** reaproveita `isValidCPF`/`normalizeCPF` de `src/domain/cpf.ts` (já usado no signup) — sem schema novo. Validação client-side (UX, feedback imediato) e server-side (boundary de segurança; nunca confiar só no client).

**Email:** `z.string().email()` padrão do Zod, client e server.

**Server-side (boundary autoritativo)** em `criarCheckoutCobrancaFn` (`src/lib/api/payment-link.functions.ts` ou onde estiver definida): antes de criar a cobrança, valida que todo campo com modo `'required'` veio preenchido e válido; campos `'optional'` são validados só se preenchidos; campos `'off'` são ignorados mesmo se vierem no payload (nunca persistidos).

## UI

**`LinkEditor.tsx`** (aba "Regras", onde hoje fica o checkbox `collectPayerName`): vira 3 selects, um por campo (Nome, Email, CPF), cada um com as opções "Não coletar" / "Opcional" / "Obrigatório".

**`pay.$slug.tsx`**: renderiza cada input condicionalmente (`mode !== 'off'`), marca asterisco/label "obrigatório" quando `mode === 'required'`, bloqueia o botão de pagamento até que todos os campos obrigatórios estejam preenchidos e válidos (CPF com checksum ok, email com formato ok).

## Fora de escopo desta spec

- Customização visual do checkout (spec 2).
- Campo `delivery_type` / entrega digital / email pós-pagamento (spec 3) — só preparamos o gancho (`effectiveFieldModes`).
- Pagamento em cripto (spec 4).
- Campos customizados livres (fora dos 3 predefinidos) — não faz parte do pedido original.

## Testes

- `src/domain/checkout-fields.test.ts`: `effectiveFieldModes` — casos com/sem entrega digital, override de email.
- Migration: teste de que `collect_payer_name=true/false` mapeia corretamente nos dados de seed/fixture existentes (se houver teste de schema) — ou nota manual de verificação pós-deploy se não houver framework de teste de migration no projeto.
- `pay.$slug.test.tsx` (se existir suíte de componente) ou teste de server function: payload com campo obrigatório vazio é rejeitado (400/DomainError); payload com CPF inválido é rejeitado; payload completo e válido persiste em `linkPayments.payerEmail`/`payerCpf`.
- `LinkEditor.test.tsx`: salvar os 3 selects envia os valores corretos pro backend.
