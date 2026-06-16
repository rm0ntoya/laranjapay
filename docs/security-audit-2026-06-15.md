# UltraPay — Auditoria de Segurança (2026-06-15)

Branch: `frontend-tanstack-migration`. Escopo: app PIX (TanStack Start + Drizzle/Postgres) após a migração de frontend e religação do backend. Metodologia: lentes OWASP/API do conjunto Anthropic-Cybersecurity-Skills (IDOR/BOLA, mass-assignment, excessive-data-exposure, auth-weakness, business-logic/race, secrets, webhooks) aplicadas por revisão de código (sem rodar scanners ofensivos).

## Veredito sobre a invariante exigida

> "Toda decisão de saldo, transferência e senha/PIN deve ser feita no servidor; nada sensível exposto ao cliente."

**PASS.** Evidências:
- Toda server fn deriva o `userId` da **sessão** (`authMiddleware` → `context.userId`); **nenhuma** aceita `userId` do input do cliente (verificado em todas as `src/lib/api/*.functions.ts`).
- Decisões de dinheiro vivem nos serviços do servidor: débito/crédito em `src/services/ledger.ts` (dupla-entrada, idempotência), `envio.ts` (KYC + PIN + reversão), `cobranca.ts`. O cliente só envia intenção (valor, chave); o servidor calcula taxas, valida saldo e debita.
- Senha e PIN: hash Argon2id (`auth.ts`, `security-key.ts`); verificação só no servidor; cliente nunca recebe hash (verificado: nenhuma fn retorna `passwordHash`/`keyHash`).
- Conversão de dinheiro centavos↔reais na fronteira; `reaisToCents` rejeita negativo/NaN; valores validados por zod (`positive()`).

## Achados

| # | Sev | Título | Local | Descrição | Correção |
|---|-----|--------|-------|-----------|----------|
| 1 | **High** | Troca de PIN sem chave atual | `seguranca.functions.ts` | `definirPinFn` sobrescrevia o PIN só com a sessão → sessão sequestrada redefinia o PIN e burlava o 2º fator das transferências. | **CORRIGIDO nesta auditoria** — `changeSecurityKey` exige a chave atual correta quando já existe uma; UI liga o campo "chave atual". Testado. |
| 2 | **High (ops)** | Segredos de produção placeholder | `.env.local` | `SESSION_SECRET` = `test-session-secret-...` (conhecido → cookies de sessão forjáveis se vazado); `BSPAY_WEBHOOK_TOKEN` = `dev-...-change-me`; `BSPAY_WEBHOOK_SECRET`/`BSPAY_CASHOUT_SIGNING_KEY` vazios. | Rotacionar SESSION_SECRET (≥32 chars aleatórios) e tokens antes de produção. Obter `webhook_secret` real da BSPay (ver §webhook abaixo). Não commitar (`.env*` já gitignored ✓). |
| 3 | **Medium (ops)** | Webhook BSPay sem assinatura forte em prod | `routes/api/webhook/bspay.ts` | Com `BSPAY_WEBHOOK_SECRET` vazio, a validação cai no header `X-Webhook-Token` (placeholder) em vez do HMAC. BSPay envia `X-Webhook-Signature`. Até o secret real existir, a confirmação de pagamento é fracamente autenticada. | Configurar `BSPAY_WEBHOOK_SECRET` (HMAC) — caminho já implementado e testado; ativa-se automaticamente quando o secret existe. |
| 4 | **Low** | Nome do destinatário fixo no envio | `routes/app.enviar.tsx` | A tela não coleta nome do destinatário (`recipientName` hardcoded "Carlos Mendes"); tipo da chave PIX é heurística. Não é explorável (campo informativo), mas envia rótulo errado. | Adicionar campo de nome do destinatário / seleção de contato + validador de chave PIX. |
| 5 | **Low** | CSP com `script-src 'unsafe-inline'` | `src/server.ts` | Necessário para os scripts de hidratação do TanStack Start; reduz proteção contra XSS. | Migrar para nonce por requisição (TODO já comentado no código). |
| 6 | **Low** | Rate limiter em memória | `src/lib/server/rate-limit.ts` | Por instância; em deploy multi-instância o limite não é compartilhado. | Trocar por store compartilhado (Redis/Upstash) em produção (TODO já comentado). |
| 7 | **Info** | Código de exemplo | `src/lib/api/example.functions.ts` | `getGreeting` (sample do scaffold), não usado. | Remover. |

## O que já está bem feito

- **Autoridade no servidor** em 100% das decisões de dinheiro/PIN (invariante PASS).
- **Anti-IDOR/BOLA**: toda query escopada por `userId` da sessão; testes anti-IDOR em extrato, contatos e notificações.
- **Sem mass-assignment**: zod `inputValidator` em toda fn; cliente não injeta `userId`/cents/status.
- **Sem excessive data exposure**: nenhuma fn retorna hashes ou dados de outro usuário.
- **Auth robusta**: Argon2id (senha e PIN); lockout de PIN (5 tentativas → 15 min); rejeição de PINs triviais; mitigação de timing no login; erros genéricos (sem enumeração de usuário); cookie de sessão `httpOnly` + `secure` (prod) + `sameSite=lax`, selado (iron-session).
- **Integridade financeira**: ledger dupla-entrada; idempotência por chave em envio e webhooks (sem double-spend); reversão automática em falha do provedor; gating de KYC + PIN no envio.
- **Webhooks**: validação de assinatura/token + dedupe idempotente (`webhook_eventos`).
- **Plataforma**: rate limiting (login/signup/envio); 5 security headers; **zero segredos no bundle client** (verificado por grep de nomes e valores); `.env*` gitignored e ausente do histórico.

## Prioridade de correção

**Antes de produção (config/ops):**
1. Rotacionar `SESSION_SECRET` e `BSPAY_WEBHOOK_TOKEN` (achado #2).
2. Configurar `BSPAY_WEBHOOK_SECRET` e validar `DIDIT_*` reais (achados #2, #3).

**Código (próximas iterações):**
3. Campo de nome do destinatário + validador de chave PIX no envio (#4).
4. CSP com nonce (#5); store compartilhado de rate limit (#6); remover `example.functions.ts` (#7).

**Corrigido nesta auditoria:** #1 (troca de PIN exige chave atual).
