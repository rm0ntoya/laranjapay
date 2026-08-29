# GA4 — funil da landing à primeira venda

**Data:** 2026-08-29
**Objetivo:** medir onde as pessoas desistem entre a landing page e a primeira venda,
com diagnóstico do motivo do abandono em cada passo do cadastro.

## Problema

O LaranjaPay não tem analytics nenhum hoje — sem gtag, sem GTM, sem produto de eventos.
Não existe forma de responder "quantos visitantes da landing viram cadastro" nem "em qual
passo do wizard as pessoas travam". As únicas métricas são de negócio (transações,
usuários), todas *depois* da conversão.

## Descoberta que molda o desenho

A conta é criada **no passo 1** do `RegisterWizard` (`submitStep1` chama `signupFn`). Os
passos 2–5 completam um cadastro que já existe no banco. Portanto "desistência de cadastro"
são dois problemas distintos, e o funil precisa separá-los:

- **Pré-conta** (landing → passo 1): perda de visitante. Ninguém sabe quem foi.
- **Pós-conta** (passos 2–5 + KYC): a pessoa existe em `users`, com cadastro incompleto —
  é recuperável por e-mail/WhatsApp, e por isso a métrica mais acionável do funil.

## Decisões

| Decisão | Escolha | Por quê |
|---|---|---|
| Fim do funil | Primeiro Pix **recebido** pelo vendedor | É a jornada completa até a receita |
| Consentimento | Banner + Consent Mode v2 | Plataforma lida com CPF e documentos; postura defensável na LGPD |
| Instrumentação | `gtag` tipado no código, sem GTM | Eventos versionados, revisáveis em PR, testáveis |
| Costura cliente↔servidor | `client_id` persistido em `users` | A venda nasce no webhook, não no navegador |

## Arquitetura

```
navegador                                    servidor
─────────                                    ────────
landing / wizard                             signupFn ── grava users.ga_client_id
   │ track(evento)                                            │
   ▼                                                          │
lib/analytics/client.ts                                       │
   │ gtag  (só após consentimento)                            ▼
   ▼                                          processCobrancaWebhook (primeiro Pix)
  GA4  ◀────────────────────────────────────  lib/analytics/server.ts
                Measurement Protocol            (client_id + user_id)
```

Três módulos, uma responsabilidade cada:

- **`src/lib/analytics/events.ts`** — dicionário. União TypeScript de todos os eventos e
  seus parâmetros. É a única fonte de verdade sobre o que existe; nenhum `gtag` solto pelo
  código.
- **`src/lib/analytics/client.ts`** — carrega o gtag, aplica Consent Mode, expõe
  `track(event)`. No-op sem consentimento ou sem `VITE_GA4_ID`.
- **`src/lib/analytics/server.ts`** — Measurement Protocol via `fetch`, sem SDK.

## Dicionário de eventos

| # | Evento | Parâmetros | Onde dispara |
|---|---|---|---|
| 1 | `landing_view` | `utm_source`, `utm_medium`, `utm_campaign`, `ref` | rota `/` |
| 2 | `cta_cadastro_click` | `secao` | CTAs da landing |
| 3 | `cadastro_iniciado` | — | wizard monta |
| 4 | `cadastro_passo_concluido` | `passo` (1–5), `passo_nome` | cada avanço de passo |
| 5 | `cadastro_passo_erro` | `passo`, `motivo` | cada `setError` |
| 6 | `conta_criada` | `user_id` | `signupFn` ok |
| 7 | `email_verificado` | `user_id` | passo 3 ok |
| 8 | `kyc_enviado` / `kyc_aprovado` / `kyc_recusado` | `user_id` | passo 4, `/onboarding/retorno` |
| 9 | `cadastro_concluido` | `user_id` | passo 5 |
| 10 | `primeira_cobranca_criada` | `user_id` | servidor |
| 11 | `primeira_venda` | `user_id`, `value`, `currency: "BRL"` | servidor, no webhook |

Eventos 4 e 5 são o núcleo do diagnóstico: cruzados por `passo`, mostram **onde** cai e
**por quê**. `motivo` vem do texto já existente em `setError`, normalizado para slug
(`cpf_invalido`, `email_ja_cadastrado`, `cep_nao_encontrado`, `codigo_invalido`, …).

## Identidade e privacidade

- Coluna nova `users.ga_client_id` (text, nullable).
- O cliente lê o `client_id` do cookie `_ga` e envia junto no `signupFn`; o servidor grava.
- Eventos de servidor mandam `client_id` + `user_id` — o GA4 cola a venda na visita original.
- **Nunca** enviar CPF, e-mail, nome, telefone ou endereço. Só o UUID interno e o `client_id`.
- Eventos de servidor não dependem do banner: são dados próprios de transação, não leitura
  de cookie no dispositivo do usuário.

## Consentimento

`ConsentBanner` renderizado na landing. Antes do aceite, Consent Mode v2 com
`analytics_storage: denied` e `ad_storage: denied`. No aceite, `analytics_storage: granted`.
Escolha guardada em `localStorage`, com leitura defensiva (try/catch) — janela anônima ou
site data bloqueado devolvem "sem escolha", que equivale a negado.

## Arquivos tocados

| Arquivo | Mudança |
|---|---|
| `src/lib/analytics/{events,client,server}.ts` | novos |
| `src/components/ConsentBanner.tsx` | novo |
| `src/routes/__root.tsx` | bootstrap do gtag + banner |
| `src/routes/index.tsx` + seções de CTA | eventos 1 e 2 |
| `src/components/auth/RegisterWizard.tsx` | eventos 3–7, 9 (5 pontos de sucesso, 5 de erro) |
| `src/routes/onboarding.retorno.tsx` | evento 8 |
| `src/lib/api/auth.functions.ts` | recebe e grava `gaClientId` |
| `src/services/cobranca.ts` | eventos 10 e 11 |
| `src/db/schema/users.ts` + migration | `ga_client_id` |

## Testes

- `events.ts` — formato e nomes dos eventos (vitest).
- `server.ts` — payload do Measurement Protocol, com `fetch` mockado; e que não dispara sem
  `GA4_API_SECRET`.
- `client.ts` — `track` é no-op sem consentimento.
- Não testar o gtag em si: é script de terceiro.

## Fora de escopo

- Funil do comprador no checkout (`pay.$slug`) — outro funil, outra decisão.
- Export para BigQuery — a instrumentação não impede ligar depois.
- Tabela própria de eventos no Postgres — só se o GA4 se mostrar insuficiente.

## Riscos

- **Consent Mode deixa buracos no funil.** Quem recusa não é medido; o GA4 modela, mas o
  número absoluto fica menor que a realidade. É o preço da escolha de privacidade.
- **GA4 diz onde, não por quê.** Mitigado pelo parâmetro `motivo` no evento de erro.
- **Bloqueadores de anúncio** derrubam o gtag para parte dos visitantes. Os eventos de
  servidor (venda) são imunes — por isso o topo do funil subestima e a base não.
