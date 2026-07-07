# Sistema de emails transacionais — design

Data: 2026-07-06 (fecha o brainstorm iniciado em 2026-06-18)

## Correção importante em relação ao brainstorm original

O brainstorm de 2026-06-18 partia da premissa de que o projeto não tinha nenhuma infra de email e propunha usar Resend. **Isso mudou**: o projeto já tem uma infra de email completa e em produção, via SMTP (`nodemailer`), em `src/lib/email/`:

- `src/lib/email/smtp.ts` — `getTransporter()` (nodemailer, credenciais `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASS`) + `smtpFrom()` (`SMTP_FROM`, default `'LaranjaPay <no-reply@laranja.site>'`).
- `src/lib/email/templates.ts` — templates existentes: `verificationEmail`, `passwordResetEmail`, `kycApprovedEmail`, `kycRejectedEmail`, `kycFeeAnnouncementEmail`, `deliveryEmail`, `cobrancaEmailTemplate`, `cobrancaReminderEmail`, `cobrancaThankYouEmail`. Todos retornam `EmailContent { subject, html, text }`. Duas famílias de layout: `shell()` (cartão com código, usado por verificação/reset de senha) e templates "simples" tipo `kycApprovedEmail`/`kycRejectedEmail` (ícone + título + parágrafos + CTA, sem código) — **os 3 templates novos deste plano seguem o padrão simples**, igual a `kycApprovedEmail`.
- `src/lib/email/send.ts` — uma função `send*Email(to, ...)` por trigger, todas chamando o `deliver()` interno do arquivo (que chama `getTransporter().sendMail(...)`).

**Não criar Resend, não criar `src/lib/email/client.ts`, não copiar logo pra `public/`** — nada disso é necessário. Os templates existentes já resolvem "logo"/URL absoluta via `absAsset()` (`templates.ts:15-19`, usa `process.env.APP_URL`) só para os que usam imagem de fato; os templates simples (`kycApprovedEmail` etc.) nem usam imagem, só um ícone emoji/CSS. Os 3 templates novos seguem esse mesmo padrão simples — sem necessidade de logo.

## Escopo (fechado com o usuário em 2026-07-06)

Exatamente 3 triggers novos, nenhum a mais por enquanto:

1. **Transfer recebida** — usuário recebe um PIX/cash-in confirmado (tanto PIX direto quanto pagamento de uma cobrança gerada).
2. **Conta criada** — welcome email logo após o cadastro.
3. **Conta desativada por admin** — admin chama `suspenderUsuario()`.

Reativação de conta (`reativarUsuario()`) **fica de fora** por decisão explícita do usuário nesta sessão.

## Descoberta importante sobre "conta criada": um único ponto de hook cobre web + mobile

`registerMobile()` (`src/services/mobile-auth-flows.ts:90-119`, usado pela API v2 `auth_register`) **já chama `signup()`** (`src/services/auth.ts:56`) internamente — não é um caminho de criação de conta paralelo, é um wrapper. Logo, o welcome email só precisa ser disparado **dentro de `signup()`**, e cobre automaticamente tanto o cadastro web (`RegisterWizard.tsx` → `src/lib/api/auth.functions.ts`) quanto o mobile/API v2. Nenhum hook duplicado é necessário.

## Novos templates (`src/lib/email/templates.ts`)

Seguem exatamente o padrão de `kycApprovedEmail`/`kycRejectedEmail` (mesmo arquivo, linhas 157-201): `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:32px 24px">`, ícone circular colorido, `<h1>`, parágrafos, CTA opcional, rodapé "LaranjaPay · Pagamentos seguros".

1. `welcomeEmail(name: string): EmailContent` — ícone laranja (`#E25A12`), título "Bem-vindo(a) à LaranjaPay!", CTA "Acessar minha conta →" para `${APP_URL}/app`.
2. `transferReceivedEmail(name: string, amountReais: number, contraparte?: string): EmailContent` — ícone verde (`#10b981`, mesma cor de sucesso já usada em `kycApprovedEmail`), título "Você recebeu um PIX!", valor formatado em BRL (`Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`), nome do pagador se disponível, CTA "Ver extrato →" para `${APP_URL}/app/extrato`.
3. `accountDeactivatedEmail(name: string): EmailContent` — ícone vermelho/âmbar (`#f59e0b`, mesma cor de `kycRejectedEmail`), título "Sua conta foi desativada", explica que o acesso foi suspenso e para falar com o suporte (`suporte@laranja.site`), sem CTA de "acessar conta" (a conta está suspensa).

## Novas funções de envio (`src/lib/email/send.ts`)

Mesmo padrão de `sendKycApprovedEmail`/`sendKycRejectedEmail` (import dinâmico do template + `deliver()`):

```ts
export async function sendWelcomeEmail(to: string, name: string): Promise<void> { ... }
export async function sendTransferReceivedEmail(to: string, name: string, amountReais: number, contraparte?: string): Promise<void> { ... }
export async function sendAccountDeactivatedEmail(to: string, name: string): Promise<void> { ... }
```

## Pontos de integração

1. **Conta criada** — `signup()` em `src/services/auth.ts:56-88`. Best-effort logo após o `db.transaction` que cria `users`+`contas` (fora da transação — mesmo motivo do push notification em `processTransferEvent`, `src/services/webhook.ts:122-138`: uma falha de SMTP não pode dar rollback numa conta já criada).
2. **Transfer recebida** — dois pontos, ambos legítimos "recebeu PIX":
   - `processPaymentEvent` em `src/services/webhook.ts:17-62` (cash-in direto, ex.: PIX pra chave da própria conta).
   - `processCobrancaWebhook` em `src/services/cobranca.ts:225-...` (pagamento de uma cobrança/QR code gerada).
   Ambos IN TX fazem `creditCashIn`/atualizações e retornam dados; o envio de email vai FORA da transação (mesmo padrão do push notification), precisando de uma query extra pra pegar `email`/`fullName` do usuário (nenhum dos dois seleciona esses campos hoje).
3. **Conta desativada** — `suspenderUsuario()` em `src/services/admin/usuarios.ts:76-78`. Hoje a função só faz um `UPDATE` sem `SELECT` prévio — precisa buscar `email`/`fullName` antes (ou depois) do update pra poder notificar.

## Erros e validação

- Falha ao enviar (SMTP fora do ar, credenciais ausentes em dev, etc.): capturada com `try/catch` + `console.error`, nunca propagada — mesmo padrão já usado em `mobile-auth-flows.ts:120-122` ao redor de `sendVerificationEmail`. A operação de negócio (signup, cashin, suspensão) sempre completa independente do email.
- `getTransporter()` lança se `SMTP_HOST`/`SMTP_USER`/`SMTP_PASS` ausentes — isso já é tratado pelo `try/catch` acima, não precisa de tratamento novo.

## Testes

- `templates.test.ts` (arquivo já existe): adicionar casos para os 3 templates novos, mesmo padrão dos testes de `verificationEmail`/`passwordResetEmail` já presentes (checar `subject`, presença de dados injetados no `html`).
- Testes de wiring usam `vi.mock('@/lib/email/send', () => ({ ... }))` — mesmo padrão de `src/services/cobranca-envio.test.ts:15-17` — pra cada um dos 3 pontos de integração, verificando que a função de envio certa é chamada com os parâmetros certos, sem bater em SMTP real.

## Fora de escopo

- Reativação de conta (`reativarUsuario()`) — sem email por enquanto (decisão do usuário, 2026-07-06).
- Preferências de opt-out/unsubscribe por usuário — os 3 triggers são transacionais (não-promocionais); o padrão de unsubscribe já existe só pra `sendBroadcastEmail` (marketing em massa), não se aplica aqui.
- Fila/retry de envio — best-effort síncrono é suficiente pro volume atual, mesmo padrão de todo o resto do arquivo `send.ts`.
- Migrar pra Resend — infra SMTP já funciona em produção, sem motivo pra trocar agora.
