# Configuração de credenciais de provedor via Admin — Design

> **Status:** aprovado em brainstorm (2026-07-10). Escopo: tela no admin pra configurar as
> chaves de API de Asaas, GGPix e Didit sem precisar redeployar. OnlyUp fica fora desta
> primeira versão (usa certificado PFX/mTLS — merece design próprio). Segredos de
> infraestrutura da própria aplicação (`SESSION_SECRET`, `MOBILE_JWT_SECRET`,
> `TOKEN_ENC_KEY`, `CRON_SECRET`) NUNCA entram nesta tela — continuam só em env var, sempre.

## 1. Contexto e motivação

Hoje toda credencial de provedor externo (Asaas, GGPix, OnlyUp, Didit) é lida direto de
`process.env.*` no module load (`src/lib/payments/instance.ts`, `src/lib/didit/instance.ts`)
ou no handler da rota de webhook (`src/routes/api/webhook/ggpix.$token.ts`). Trocar uma
chave hoje exige editar env var na Vercel + redeploy. O pedido: uma tela no admin pra
configurar essas chaves direto, sem redeploy.

## 2. Decisões (resumo)

| Decisão | Escolha |
|---|---|
| Provedores nesta v1 | Asaas, GGPix, Didit (OnlyUp fica pra depois — certificado PFX) |
| Modelo de dados | Tabela genérica `provider_credentials` (não uma tabela por provedor) |
| Prioridade | Banco vence; sem registro no banco, cai pra env var (fallback, não quebra prod hoje) |
| Criptografia | Reusa `src/lib/crypto/secret-box.ts` (AES-256-GCM, já usado por `telegram-bot.ts`) |
| Propagação de mudança | Cache in-memory por processo, TTL 60s — sem redeploy, sem query em toda chamada |
| Segredos de infra | Fora de escopo, permanecem só env var (nunca editáveis pela UI) |

## 3. Modelo de dados

Tabela nova `provider_credentials`:

```
id                uuid PK default random
provider          text NOT NULL       -- 'asaas' | 'ggpix' | 'didit'
key_name          text NOT NULL       -- 'API_KEY' | 'WEBHOOK_TOKEN' | 'BASE_URL' | ...
value_encrypted   text NOT NULL       -- formato v1.<iv>.<tag>.<data>, ver secret-box.ts
updated_at        timestamptz NOT NULL DEFAULT now()
updated_by        uuid NULL REFERENCES users(id)   -- admin que fez a última alteração
UNIQUE (provider, key_name)
```

Todos os campos (incluindo `BASE_URL`, que não é sensível) passam por `encryptSecret` —
uniformidade de código maior que o ganho de deixar um campo em claro.

### Campos por provedor (batem exatamente com as env vars reais hoje)

| Provider | key_name | Env var equivalente |
|---|---|---|
| `asaas` | `API_KEY` | `ASAAS_API_KEY` |
| `asaas` | `WEBHOOK_TOKEN` | `ASAAS_WEBHOOK_TOKEN` |
| `asaas` | `BASE_URL` | `ASAAS_BASE_URL` |
| `ggpix` | `API_KEY` | `GGPIXAPI_API_KEY` |
| `ggpix` | `WEBHOOK_TOKEN` | `GGPIXAPI_WEBHOOK_TOKEN` |
| `ggpix` | `WEBHOOK_BEARER_TOKEN` | `GGPIXAPI_WEBHOOK_BEARER_TOKEN` |
| `ggpix` | `WEBHOOK_HMAC_SECRET` | `GGPIXAPI_WEBHOOK_HMAC_SECRET` |
| `ggpix` | `BASE_URL` | `GGPIXAPI_BASE_URL` |
| `didit` | `API_KEY` | `DIDIT_API_KEY` |
| `didit` | `WEBHOOK_SECRET` | `DIDIT_WEBHOOK_SECRET` |

`DIDIT_BASE_URL`/`DIDIT_WORKFLOW_ID` ficam fora (config, não segredo de integração —
raramente trocam, sem necessidade de UI).

## 4. Serviço `src/services/provider-credentials.ts`

```ts
type Provider = 'asaas' | 'ggpix' | 'didit';

async function getCredential(db: DB, provider: Provider, keyName: string): Promise<string | undefined>
async function setCredential(db: DB, provider: Provider, keyName: string, value: string): Promise<void>
async function clearCredential(db: DB, provider: Provider, keyName: string): Promise<void>
async function listCredentials(db: DB, provider: Provider): Promise<Record<string, { masked: string; source: 'db' | 'env' | 'none' }>>
```

`getCredential`: cache in-memory (`Map<"provider:keyName", { value, expiresAt }>`, TTL 60s)
→ miss ou expirado: SELECT no banco (decrypt se achou) → não achou no banco: fallback
`process.env.<ENV_VAR_NAME>` (mapa fixo provider+keyName → nome da env var, tabela acima)
→ nada em nenhum lugar: `undefined`.

`setCredential`/`clearCredential`: upsert/delete no banco + invalida a entrada específica
do cache (não a Map inteira — troca de uma chave não deve derrubar cache de outra).

**Falha segura**: se `getCredential` retornar `undefined` num consumidor de webhook
(verificação de assinatura/token), a rota rejeita (401/403) — mesmo comportamento de hoje
quando a env var está ausente. Nunca "abre" a validação por credencial ausente.

## 5. Consumidores (trocam leitura síncrona de env var por `await getCredential(...)`)

- `src/lib/payments/instance.ts`: `buildAsaas`/`buildGgpix` deixam de rodar no module load
  (hoje são `const x = buildX()` no top-level) e viram funções assíncronas memoizadas —
  chamadas sob demanda pela primeira operação que precisar do provider, com o mesmo TTL de
  60s do cache de credenciais (não recriar o client HTTP a cada chamada, só quando a
  credencial subjacente mudar).
- `src/lib/didit/instance.ts`: mesmo tratamento — de `createDiditClient({...})` top-level
  pra factory assíncrona memoizada.
- `src/routes/api/webhook/ggpix.$token.ts`: os 2 `process.env.GGPIXAPI_WEBHOOK_*` viram
  `await getCredential(db, 'ggpix', 'WEBHOOK_BEARER_TOKEN')` / `..._HMAC_SECRET`, dentro do
  handler (já é async). Falha-segura: ausência de qualquer um dos dois mecanismos rejeita
  igual hoje.
- Rotas de webhook Asaas/Didit (se tiverem verificação de segredo por env var direta) —
  mesma troca, mesmo padrão fail-closed.

## 6. Admin UI

Nova rota `src/routes/admin.integracoes.tsx`, 3 cards (Asaas / GGPix / Didit), mesmo padrão
visual do card "Carteiras" em `admin.configuracoes.tsx` (Switch/Card/useMutation, mesmo
`useQueryClient` + `toast`).

- Cada campo mostra **valor mascarado** (`****1234`, via `maskToken` já existente) se
  configurado no banco, ou "usando variável de ambiente" se estiver caindo no fallback, ou
  "não configurado" se não tem nem banco nem env var.
- Campo de input vazio no submit = **não altera** esse campo específico (evita apagar sem
  querer ao editar só um dos campos do card). Botão "Remover override" por campo, que volta
  a usar env var (chama `clearCredential`).
- Nunca retorna a chave completa pro client — server function retorna só `masked` +
  `source`.

## 7. Server functions (`src/lib/api/provider-credentials.functions.ts`)

- `getProviderCredentialsFn` (admin-only): retorna `Record<Provider, Record<keyName, {masked, source}>>` pra popular a tela.
- `setProviderCredentialFn` (admin-only, `adminAudit` como `setWalletSettingsFn`): `{ provider, keyName, value }` → `setCredential`.
- `clearProviderCredentialFn` (admin-only, audit): `{ provider, keyName }` → `clearCredential`.

## 8. Testes

- `provider-credentials.test.ts`: `getCredential` nos 4 caminhos (cache hit, banco hit,
  fallback env var, nenhum dos dois); `setCredential` invalida só a entrada certa do cache;
  `clearCredential` volta a cair no fallback.
- Regressão: adapters Asaas/GGPix/Didit continuam funcionando com só env var setada (sem
  nada no banco) — comportamento idêntico ao de hoje.
- Webhook GGPix: ausência de credencial (nem banco nem env) rejeita, igual hoje.

## 9. Escopo do refactor de call sites (async)

`getPixProvider`, `asaas`, `ggpix`, `didit`, `treasury`, `asaasCustomers` viram assíncronos
(`getCredential` faz I/O de banco — não dá pra ser síncrono sem bloquear). Achado bom:
**toda a base já consome `instance.ts` via `await import('@/lib/payments/instance')`**
(padrão estabelecido nas tasks da feature Asaas) — nenhum import estático direto existe
(confirmado: só `cobranca-envio.ts` importa estático, e só `getPixProvider`, fácil de
ajustar). O refactor é mecânico: adicionar `await` na chamada (`await getPixProvider(wallet)`
em vez de `getPixProvider(wallet)`) nos ~9 call sites reais + os poucos que destructuram
`pix`/`treasury`/`onlyup`/`ggpix`/`asaasCustomers` direto do módulo. **Type-safe por
construção**: chamar um método (`.cashIn()` etc) numa `Promise<PixProvider>` sem `await` é
erro de compilação — o `tsc` recusa buildar se algum call site for esquecido, então não tem
como esse refactor "vazar" um site não corrigido silenciosamente.

`onlyup`/`pix` (OnlyUp está fora de escopo de credencial-por-banco nesta v1) viram
assíncronos só por consistência de assinatura — internamente continuam lendo direto de env
var (sem `getCredential`), já que o certificado PFX fica de fora por enquanto.

## 10. Fora de escopo

- OnlyUp (certificado PFX/mTLS — design separado).
- Rotação automática/expiração de chave.
- Múltiplas chaves ativas simultaneamente (ex: sandbox + prod ao mesmo tempo) — troca é
  sempre "a chave atual", sem histórico além de `updated_at`/`updated_by`.
- Auditoria de leitura (só de escrita, via `adminAudit` já existente).
