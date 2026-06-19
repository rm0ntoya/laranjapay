# Email, Verificação de Conta e Gating — Design

**Data:** 2026-06-19
**Status:** Aprovado (aguardando plano)
**Contexto:** Não existe infra de email. `users` não tem `emailVerified`. KYC = `kycStatus` (didit). Hoje o gate de `/app` redireciona para `/onboarding` se KYC≠approved — este design afrouxa isso.

## Decisões fechadas

1. **Entrega:** SMTP genérico via `nodemailer` (env), templates HTML próprios branded.
2. **Verificado = `emailVerified === true` E `kycStatus === 'approved'`.** Bloqueio de ações no **servidor + UI**.
3. **Reset de senha:** código de 6 dígitos por email (mesma mecânica da verificação).
4. **Gate `/app`:** afrouxado — só exige login; KYC/email viram "primeiros passos", não barreira de entrada.

## 1. Dados + infra de email

### Schema
- `users`: adicionar `emailVerified boolean not null default false` e `emailVerifiedAt timestamptz`.
- Nova tabela `verification_codes`:
  ```
  id uuid pk
  userId uuid fk users
  kind enum('email_verify','password_reset')
  codeHash text          -- sha256 do código de 6 dígitos (nunca texto puro)
  expiresAt timestamptz   -- ~15min
  consumedAt timestamptz  -- nulo até usar
  attempts integer default 0
  createdAt timestamptz
  INDEX(userId, kind)
  ```

### `src/lib/email/`
- `smtp.ts` — cliente nodemailer via env (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`). `nodemailer` marcado **external** no Nitro (como `undici`) para não quebrar o bundle.
- `templates.ts` — HTML responsivo branded (logo, laranja `#E25A12`, header/footer, bloco grande do código). Templates: `verificationEmail(code)`, `passwordResetEmail(code)`.
- `send.ts` — `sendVerificationEmail(user)`, `sendPasswordResetEmail(email)`: gera código, salva hash, envia. Best-effort (falha de SMTP não quebra fluxo crítico; loga).

### `src/services/verification.ts`
- `requestEmailCode(db, userId)` — gera 6 díg, hash, expira anteriores do mesmo kind, salva, retorna código (para `send.ts`). Rate-limit.
- `confirmEmailCode(db, userId, code)` — valida hash+expiração+attempts; consome; marca `emailVerified`.
- `requestPasswordReset(db, email)` — resolve user por email; se existe, gera código; **resposta sempre genérica** (anti-enumeração).
- `confirmPasswordReset(db, email, code, newPassword)` — valida; troca `passwordHash` (reusa hashing de `services/auth`).
- Tentativas excedidas (ex. 5) invalida o código.

## 2. Fluxos

### Verificação de conta
- No signup: dispara `sendVerificationEmail` (best-effort).
- UI: painel/modal "Verificar email" — email exibido, input OTP 6 dígitos (`input-otp`, já no projeto), "Reenviar código" com cooldown ~60s.
- Server fns: `requestEmailCodeFn`, `confirmEmailCodeFn`.

### Reset de senha
- Público via "Esqueceu a senha?" no `AuthCard`: passo 1 email → `requestPasswordResetFn` (genérico); passo 2 código + nova senha → `confirmPasswordResetFn`.
- Rate-limit por email/IP. Expira ~15min, consumido após uso.

### Trocar senha (logado)
- `/app/config/seguranca`: "Alterar senha" (senha atual + nova), sem email.

## 3. Gating + UI

### Gate
- `/app` `beforeLoad`: exige só `userId` (remove redirect forçado a `/onboarding`).
- Helper servidor `isFullyVerified(user)` = `emailVerified && kycStatus==='approved'`. `requireVerified()` lança `NOT_VERIFIED` (DomainError) se incompleto.

### Bloqueio de ações (servidor)
Server fns de dinheiro chamam `requireVerified()` no início: cobrança (`criarCobrancaFn`), envio (`criarEnvioFn`), transferência interna, link de pagamento, criar API app, cripto (`requestDepositFn`/`requestCryptoChargeFn`/`requestWithdrawFn`/`convertExecuteFn`). Recusam com `NOT_VERIFIED`.

### UI
- **Banner topo (AppShell):** faixa de aviso quando não verificado — texto conforme o que falta ("Verifique seu email" / "Conclua a verificação de documentos") + CTA. Some quando tudo completo. Estado vem de uma server fn `getVerificationStatusFn` (`{ emailVerified, kycApproved }`).
- **Botões de ação desabilitados** com tooltip "Verifique email e documentos" quando não verificado.
- **Primeiros passos (`/app` index):** card com checklist:
  1. Verificar email (abre modal OTP)
  2. Verificar documentos (CTA → fluxo KYC/didit existente)
  3. (opcional) completar perfil (nome/username)
  - **X** para dispensar — habilitado **somente** quando todos os passos obrigatórios (email + KYC) completos; antes fica desabilitado com dica. Dispensa persistida em `localStorage`.

## Componentes

- `src/lib/email/{smtp,templates,send}.ts`
- `src/services/verification.ts` + teste
- `src/lib/api/verification.functions.ts` — server fns (requestEmailCode/confirmEmailCode/requestPasswordReset/confirmPasswordReset/getVerificationStatus/changePassword)
- `src/components/app/EmailVerifyDialog.tsx` — modal OTP
- `src/components/app/VerificationBanner.tsx` — faixa topo
- `src/components/app/PrimeirosPassos.tsx` — checklist com X condicional
- `AuthCard.tsx` — fluxo "esqueci a senha" (2 passos)
- gating helper `src/lib/verification-gate.ts` (`isFullyVerified`, `requireVerified`)

## Testes

- `verification.test.ts`: geração/hash/expiração/consumo/attempts; reset troca senha; anti-enumeração (resposta genérica).
- `verification-gate.test.ts`: `isFullyVerified` combinações; `requireVerified` lança quando incompleto.
- email: `templates` renderizam código; `send` chama smtp com from/to corretos (mock do transporter).

## Não-objetivos (YAGNI)

- Sem 2FA/login por email (só verificação de conta e reset).
- Sem reenvio ilimitado (cooldown + rate-limit).
- Sem mudança no provedor de KYC (didit permanece).
- Banner/primeiros-passos não bloqueiam navegação — só ações de dinheiro são bloqueadas.
