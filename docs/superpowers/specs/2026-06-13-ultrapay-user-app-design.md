# UltraPay — Spec de Design do App do Usuário (com Arquitetura de Segurança)

- **Documento:** Design / Especificação Funcional + Segurança
- **Escopo desta versão:** App do usuário final (frontend) + as regras de backend, segurança e modelo financeiro que o app depende para ser correto e seguro.
- **Fora de escopo desta versão:** Painel administrativo (spec própria), implementação detalhada da API de revenda (spec própria), integração linha-a-linha com a bspay (doc de integração própria). Esses pontos são referenciados aqui no nível de contrato/limite, mas detalhados em specs separadas.
- **Data:** 2026-06-13
- **Status:** Aprovado para escrita de plano de implementação

---

## 1. Visão geral

UltraPay é um SaaS de gateway de pagamentos PIX. Ele revende, de forma transparente, a infraestrutura de PIX da **bspay** (provedor PSP). O usuário final **nunca** sabe que a bspay existe.

Modelo de produto:

- Cada usuário tem uma **conta com saldo custodial** (ledger interno). O dinheiro real fica pooled em **uma única conta bspay da empresa** ("house account").
- O usuário **recebe** PIX (cash-in): geramos uma cobrança via bspay, o pagador paga, o valor cai na house account, e creditamos o **líquido** no saldo interno do usuário.
- O usuário **envia/saca** PIX (cash-out): debitamos o saldo interno e mandamos um PIX via bspay para a chave informada (de terceiro ou dele mesmo — saque = enviar para a própria chave).
- Cobramos uma **taxa** (percentual + fixa) sobre cada transação. O usuário vê **uma taxa só**; internamente separamos o **custo bspay** da **nossa margem** para apuração de lucro.
- O sistema expõe uma **API de revenda** para os usuários integrarem programaticamente (a fachada da nossa plataforma, equivalente ao que a bspay oferece para nós).

### 1.1 Objetivos

1. Permitir cadastro com KYC completo (documento + selfie).
2. Receber PIX (cobrança com QR Code + copia-e-cola), com toggle valor de face / líquido desejado.
3. Enviar/sacar PIX com chave de segurança de 6 dígitos obrigatória.
4. Extrato completo com bruto/taxa/líquido, filtros, comprovante e exportação.
5. Relatórios com gráficos e total de taxas pagas.
6. API de revenda (chaves + webhooks) para o usuário.
7. Contatos/Favoritos, limites diários de envio, suporte in-app.
8. Garantias de segurança financeira: impossível sacar mais que o saldo, impossível creditar depósito em duplicidade, impossível acessar dados/saldo de outra conta.

### 1.2 Não-objetivos (MVP)

- Agendamento de PIX (pós-MVP).
- Central de notificações in-app dedicada (alertas ficam no dashboard; emails transacionais existem como backend).
- 2FA por app autenticador (planejado, não MVP — ver §11.3).
- Cartão, boleto, cripto ou qualquer trilho que não seja PIX.
- Multi-moeda. Tudo em BRL.

### 1.3 Decisões travadas (resumo das definições de brainstorming)

| Decisão | Valor |
|---|---|
| Modelo de dinheiro | Carteira custodial (saldo interno; fundos pooled na house account bspay) |
| KYC | Completo (documento + selfie + liveness), bloqueia transações até aprovar |
| Plataforma | Web responsivo (sidebar no desktop, bottom-nav no mobile) |
| Visual | Clean Light (branco, azul confiança `#0b3d91`, espaçoso) |
| Enviar vs Sacar | Fluxo único "Enviar" (saque = enviar para própria chave) |
| Consulta de chave (DICT) | **Indisponível** na bspay → usuário **digita o nome** do recebedor; auto-fill é melhoria futura |
| Receber — valor | Toggle: valor de face **ou** líquido desejado (gross-up) |
| Taxa | Percentual + fixa, configurável no admin (ex: 2% + R$ 0,50) |
| Extras MVP | Contatos/Favoritos, limites diários de envio, suporte in-app |

---

## 2. Personas e papéis

| Papel | Descrição | Acesso |
|---|---|---|
| **Visitante** | Não autenticado | Landing, cadastro, login, recuperação de senha |
| **Usuário não verificado** | Cadastrado, KYC pendente/em análise/recusado | Dashboard em modo limitado; **não** transaciona |
| **Usuário verificado** | KYC aprovado | Todas as funções do app |
| **Usuário bloqueado/suspenso** | Marcado pelo admin ou por antifraude | Login pode ser permitido em modo somente-leitura ou totalmente bloqueado (config) |
| **Admin** | Dono (você) | Fora do escopo deste spec; acessa painel separado |
| **Sistema** | Webhooks bspay, jobs, conciliação | Atores não-humanos que mutam o ledger sob regras estritas |

Este spec cobre **Visitante → Usuário verificado**. Admin e Sistema aparecem apenas como contratos de fronteira.

---

## 3. Glossário e conceitos centrais

- **House account:** a única conta bspay da empresa onde todo o dinheiro real fica.
- **Saldo interno / ledger:** registro contábil por usuário no nosso banco. A soma de todos os saldos internos **deve** ser conciliável com o saldo da house account (menos a margem retida). Ver §9.
- **Cash-in / Depósito:** usuário recebe PIX. Endpoint bspay: `create-qrcode`.
- **Cash-out / Envio / Saque:** usuário envia PIX. Endpoint bspay: `fazer-um-pagamento`.
- **Taxa de face / valor de face:** o valor que o pagador efetivamente paga no QR.
- **Líquido:** o valor creditado/recebido após taxas.
- **Chave de segurança:** PIN de 6 dígitos exigido em todo cash-out. **Distinta** da senha de login.
- **Custo bspay:** o que a bspay nos cobra por transação.
- **Margem:** nosso lucro = taxa cobrada do usuário − custo bspay − custos fixos de PIX.
- **Idempotência:** propriedade de que processar o mesmo evento N vezes produz o mesmo efeito de processá-lo uma vez. Central para não duplicar depósitos.
- **Disponível vs A liberar:** saldo que pode ser usado agora vs valores ainda em janela de retenção/confirmação.

### 3.1 Representação monetária (regra dura)

- **Todo valor monetário é armazenado e calculado como inteiro de centavos (`bigint`/`integer`), nunca `float`.** Ex.: R$ 1.000,00 = `100000`.
- Conversão para exibição só na borda de apresentação (`Intl.NumberFormat('pt-BR', { style:'currency', currency:'BRL' })`).
- Nenhuma aritmética financeira em ponto flutuante em lugar nenhum da stack.

---

## 4. Modelo financeiro e motor de taxas

### 4.1 Configuração de taxa (definida no admin, consumida pelo app)

A taxa é configurável por **direção** (cash-in e cash-out independentes):

```
fee_config = {
  cash_in:  { percent_bps: <int>, fixed_cents: <int> },
  cash_out: { percent_bps: <int>, fixed_cents: <int> }
}
```

- `percent_bps` em **basis points** (1% = 100 bps) para evitar fração. Ex.: 2% = `200`.
- `fixed_cents` em centavos. Ex.: R$ 0,50 = `50`.
- O app **lê** a config vigente para mostrar prévias; o **backend é a fonte da verdade** e recalcula no momento da transação (o app nunca decide a taxa final).

### 4.2 Fórmula da taxa

Para um valor base `V` (centavos):

```
fee(V) = ceil(V * percent_bps / 10000) + fixed_cents
```

- **Arredondamento:** a parte percentual é arredondada **para cima** (`ceil`) ao centavo — a taxa nunca favorece o usuário por arredondamento (decisão de negócio; evita rombo de centavos no agregado).
- `fee(V)` é sempre ≥ `fixed_cents`.

### 4.3 Cash-in (Receber) — dois modos (toggle)

**Modo A — Valor de face:** usuário digita `V` que o pagador vai pagar.
```
valor_pago_pelo_pagador = V
taxa = fee_cash_in(V)
liquido_creditado = V − taxa            // pode ser ≥ 0; se taxa ≥ V, cobrança é inválida (ver §4.6)
```
Exemplo: `V = 100000` (R$1000), taxa 2% + R$0,50 → `taxa = ceil(100000*200/10000) + 50 = 2000 + 50 = 2050`; `liquido = 97950` (R$ 979,50).

**Modo B — Líquido desejado (gross-up):** usuário digita `N` que quer **receber líquido**. Resolvemos o `G` (valor de face) tal que `G − fee_cash_in(G) = N`:
```
// fee = ceil(G*p/10000) + f  ; aproximação fechada e depois ajuste de ceil:
G ≈ ceil( (N + fixed_cents) / (1 − percent_bps/10000) )
// então recomputa: enquanto (G − fee_cash_in(G)) < N: G += 1   (correção do ceil, no máx alguns centavos)
valor_pago_pelo_pagador = G
```
Exemplo: `N = 100000`, 2% + R$0,50 → `G ≈ ceil((100000+50)/0.98) = ceil(102091.8) = 102092`; verifica `fee = ceil(102092*0.02)+50 = 2042+50 = 2092`; `102092 − 2092 = 100000` ✓. Pagador paga R$ 1.020,92.

A UI deixa **explícito** qual modo está ativo e mostra as duas pontas ("Pagador paga X · você recebe Y").

### 4.4 Cash-out (Enviar/Sacar) — taxa por cima

Usuário informa `A` = valor que o **recebedor** vai receber. Debitamos `A + taxa` do saldo.
```
taxa = fee_cash_out(A)
total_debitado = A + taxa
// regra de saldo: total_debitado ≤ saldo_disponivel  (ver §8 — atomicidade)
```
Exemplo: `A = 50000` (R$500), 2% + R$0,50 → `taxa = ceil(50000*0.02)+50 = 1000+50 = 1050`; `total_debitado = 51050` (R$ 510,50).

**"Enviar tudo / sacar máximo":** dado saldo `B`, o maior `A` que cabe:
```
A_max = floor( (B − fixed_cents) * 10000 / (10000 + percent_bps) )
// e ajusta para baixo enquanto A_max + fee_cash_out(A_max) > B
```
A UI oferece botão "usar saldo total" que calcula `A_max` (recomputado/validado no backend).

### 4.5 Captura de custo bspay e apuração de margem

- A taxa **cobrada do usuário** (§4.1–4.4) é a fonte de verdade da UI.
- Separadamente, cada transação registra `custo_bspay_cents` (o que a bspay nos cobrou, obtido da resposta/retorno da bspay ou da tabela de custo configurada).
- `margem_cents = taxa_cobrada − custo_bspay − custo_fixo_pix` (apurado para o admin; **não exibido ao usuário**).
- Se a taxa cobrada ficar **menor** que o custo bspay (config mal ajustada), o sistema **não bloqueia a transação do usuário**, mas registra `margem` negativa e dispara alerta interno (proteção operacional, não do usuário).

### 4.6 Casos inválidos de taxa

- Cash-in modo face com `V ≤ taxa`: cobrança rejeitada na UI ("valor mínimo para cobrança é R$ X,XX", onde X = menor V com líquido ≥ 1 centavo).
- Cash-out com `A + taxa > saldo`: bloqueado (ver §8).
- Valor `≤ 0`, não numérico, ou acima de teto configurado: rejeitado com mensagem específica.

---

## 5. Arquitetura (visão de alto nível)

```
[Browser SPA]  --HTTPS-->  [API UltraPay (backend)]  --HTTPS-->  [bspay PSP]
     |                          |   |   |                            |
   sessão                   AuthZ  Ledger  FeeEngine            create-qrcode
   (cookie httpOnly)        (RBAC) (DB tx)  (config)            fazer-um-pagamento
                                |                                consultar-transação
                          [Postgres]  <----- webhooks bspay -----  (eventos pago / cash-out)
                          [Audit log]
                          [Job queue] (conciliação, retries, expiração)
```

Princípios:
- **O frontend nunca é autoridade sobre dinheiro, taxa, saldo ou permissão.** Ele apenas exibe e coleta. Toda decisão financeira/autorização é server-side.
- **Backend-for-frontend:** a SPA fala só com a nossa API; a bspay é invisível e só é chamada server-side.
- **Banco transacional (Postgres ou equiv.)** com transações ACID para todas as mutações de saldo.
- **Webhooks da bspay** são a fonte de confirmação de cash-in/cash-out, processados de forma idempotente (§7, §10).

> Embora o foco do projeto seja a interface, as garantias de segurança pedidas (não sacar além do saldo, não duplicar depósito, não invadir contas) **só podem ser cumpridas no backend**. Por isso o spec detalha as regras server-side que o frontend assume como contrato.

---

## 6. Arquitetura de informação e navegação

### 6.1 Navegação principal (6 áreas)

| Ordem | Área | Rota | Ícone (conceito) |
|---|---|---|---|
| 1 | Início (Dashboard) | `/app` | casa |
| 2 | Receber | `/app/receber` | seta-entrando |
| 3 | Enviar | `/app/enviar` | seta-saindo |
| 4 | Extrato | `/app/extrato` | lista |
| 5 | Relatórios | `/app/relatorios` | gráfico |
| 6 | Configurações | `/app/config` | engrenagem |

Desktop: **sidebar fixa** à esquerda (≥1024px). Mobile: **bottom-nav** com 5 itens + "mais" para Configurações; ou bottom-nav de 5 com Configurações no header. (Decisão de UI fina no plano de implementação.)

### 6.2 Fora da navegação principal

- **Onboarding/KYC** — fluxo isolado em `/onboarding/*`, sem a navegação principal, mostrado até KYC aprovado.
- **Detalhe de transação** — `/app/extrato/:id`, abre de qualquer lista (dashboard, extrato).
- **Contatos/Favoritos** — `/app/contatos` (acessível de "Enviar" e Configurações).
- **Suporte/Ajuda** — `/app/ajuda`.
- **Alertas** — sino no header, dropdown leve (não é central completa).
- **Configurações** tem sub-rotas: `/app/config/perfil`, `/seguranca`, `/api`, `/chaves`.

### 6.3 Estados globais de conta (afetam toda a navegação)

| Estado | Efeito na UI |
|---|---|
| KYC pendente/em análise | Redireciona para `/onboarding`; dashboard só leitura com banner |
| KYC recusado | Tela de motivo + reenvio de documento |
| Chave de segurança não criada | Banner persistente; "Enviar" exige criar a chave antes do primeiro envio |
| Conta suspensa | Banner vermelho; ações de cash-out desabilitadas; mensagem para suporte |
| Sessão expirada | Redirect para login preservando rota de retorno |

---

## 7. Modelo de estados de transação (state machine)

Toda transação (cash-in e cash-out) é uma entidade com estado explícito. **O saldo só muda em transições específicas.**

### 7.1 Cash-in (depósito)

```
PENDING_PAYMENT  --(webhook: pago)-->  CONFIRMED  --(crédito aplicado)-->  COMPLETED
       |                                                                       
       +--(expira / TTL do QR)-->  EXPIRED
       +--(webhook: falha/estorno)-->  FAILED
```

- `PENDING_PAYMENT`: QR gerado, aguardando pagamento. **Saldo não muda.**
- `CONFIRMED`: webhook de pagamento recebido e validado. Dispara o crédito.
- `COMPLETED`: líquido creditado no ledger (linha de ledger gravada). **Único estado que aumenta saldo.**
- `EXPIRED`/`FAILED`: terminais, sem efeito no saldo.

### 7.2 Cash-out (envio/saque)

```
REQUESTED  --(validações + débito reservado)-->  PROCESSING  --(bspay ok / webhook)-->  COMPLETED
   |                                                  |
   |                                                  +--(bspay falha / webhook falha)-->  FAILED --> (estorno do débito)
   +--(falha de validação: saldo, chave, limite)-->  REJECTED  (sem débito)
```

- `REQUESTED`: usuário confirmou com a chave de segurança. Backend valida.
- `PROCESSING`: débito **já reservado** no ledger (saldo disponível reduzido) **antes** de chamar a bspay — evita gasto duplo concorrente.
- `COMPLETED`: bspay confirmou o envio. Débito efetivado.
- `FAILED`: bspay recusou/erro → **estorno** automático (linha de ledger reversa devolve o valor + taxa ao disponível).
- `REJECTED`: nem chegou a debitar.

Regra: **transições são idempotentes e válidas só na direção do diagrama.** Um webhook duplicado para uma transação já `COMPLETED` é ignorado (no-op auditado).

---

## 8. Integridade de saldo — impossível sacar mais do que tem

Este é um requisito de segurança crítico. Mecanismos combinados:

### 8.1 Débito atômico com trava

- O débito de cash-out roda dentro de **uma transação de banco** com **trava pessimista** na linha de saldo do usuário:
  ```sql
  BEGIN;
  SELECT saldo_disponivel FROM contas WHERE user_id = $1 FOR UPDATE;  -- trava a linha
  -- valida: saldo_disponivel >= (A + taxa) AND limite_diario_ok AND status=verificado
  -- insere linha de ledger de débito; atualiza saldo_disponivel
  COMMIT;
  ```
- `FOR UPDATE` serializa débitos concorrentes do mesmo usuário → **dois envios simultâneos não conseguem ambos passar** se só há saldo para um.
- Alternativa equivalente: `UPDATE contas SET saldo = saldo - X WHERE user_id=$1 AND saldo >= X` e checar `rows_affected = 1`. A condição `saldo >= X` no `WHERE` é a barreira atômica.

### 8.2 Constraint de não-negatividade

- `CHECK (saldo_disponivel >= 0)` na tabela de saldo (defesa em profundidade — mesmo um bug de aplicação não consegue gravar saldo negativo).
- Ledger é **append-only**; saldo é derivável/materializado da soma das linhas confirmadas. Conciliação periódica compara saldo materializado vs soma do ledger (job) e alerta divergência.

### 8.3 Reserva antes de chamar a bspay

- O débito é **reservado** (estado `PROCESSING`) **antes** da chamada externa. Se a bspay falhar, estorna. Isso impede a janela onde o usuário dispara N envios enquanto o primeiro está "em voo".

### 8.4 Limites diários

- Limite diário de envio (configurável, e ajustável pelo usuário até um teto definido pelo admin) é checado dentro da mesma transação de débito, somando os cash-outs do dia (timezone America/Sao_Paulo).

---

## 9. Modelo de ledger (contabilidade de dupla entrada)

Para correção financeira e auditabilidade, o saldo **não** é um campo solto que somamos/subtraímos ad hoc; ele é derivado de um **ledger append-only**.

### 9.1 Entidades

```
conta_usuario        (1 por usuário)  { id, user_id, saldo_disponivel_cents, saldo_a_liberar_cents, status }
ledger_entry         (append-only)    { id, conta_id, transacao_id, tipo, valor_cents (assinado),
                                        categoria(bruto|taxa|estorno), created_at, hash_anterior }
transacao            { id, user_id, direcao(cash_in|cash_out), estado, valor_base_cents, taxa_cents,
                       custo_bspay_cents, liquido_cents, bspay_ref, idempotency_key, created_at }
```

- Cada transação que mexe em dinheiro gera **uma ou mais** `ledger_entry` (ex.: cash-out gera entrada de débito do bruto e da taxa; estorno gera entradas reversas).
- `saldo_disponivel` é materializado para leitura rápida, mas **deve** bater com `SUM(ledger_entry.valor)` confirmado. Job de conciliação valida.
- Opcional (recomendado): **encadeamento por hash** (`hash_anterior`) para tornar o ledger tamper-evident.

### 9.2 Invariantes (asserções verificáveis)

1. `saldo_disponivel >= 0` sempre.
2. `saldo_disponivel == SUM(ledger confirmado do usuário)`.
3. `SUM(todos os saldos dos usuários) + margem_retida == saldo conciliado da house account bspay` (conciliação macro; tolerância para transações em trânsito).
4. Nenhuma `ledger_entry` é atualizada ou deletada (append-only). Correções são novas entradas reversas.
5. Uma `transacao` de cash-in só gera crédito **uma vez** (garantido por idempotência §10).

---

## 10. Idempotência — impossível duplicar depósito

### 10.1 Webhooks da bspay

- A bspay notifica pagamento (cash-in) e transferência (cash-out) via webhook (`evento-de-pagamento`, `evento-de-transferência-cash-out`).
- **Cada webhook é processado de forma idempotente:**
  - Extraímos um **identificador único do evento** (id da transação bspay / endToEndId / external_id que enviamos).
  - Tabela `webhook_evento_processado (provider_event_id PK, transacao_id, processed_at)`.
  - O processamento roda em transação: `INSERT ... ON CONFLICT (provider_event_id) DO NOTHING`; se `rows_affected = 0`, o evento **já foi processado** → no-op (logado).
- O crédito de cash-in **só** acontece dentro desse processamento idempotente. Reentregas do mesmo webhook **não** creditam de novo.

### 10.2 Idempotência na origem (cash-out)

- Toda chamada a `fazer-um-pagamento` na bspay envia um `external_id` **único e determinístico** por `transacao_id`. Retries de rede reusam o mesmo `external_id` → a bspay não duplica o pagamento, e nós não duplicamos o débito.
- A criação de uma transação de cash-out a partir da UI usa uma **idempotency key** (gerada no cliente + validada no servidor) para que um duplo clique/duplo submit não crie duas transações.

### 10.3 Conciliação de reforço

- Job periódico chama `consultar-transação`/`consultar-saldo` na bspay para reconciliar estados que possam ter perdido webhook (rede). Transações `PENDING/PROCESSING` há mais de X minutos são consultadas ativamente.

### 10.4 Segurança do webhook

- Endpoint de webhook valida **autenticidade**: assinatura/HMAC do provider se disponível, e/ou allowlist de IP, e/ou token secreto no path/header. Webhook não autenticado é rejeitado (`401`) e auditado.
- Nunca confiamos em valores monetários vindos só do webhook sem cruzar com a transação que **nós** criamos (o valor creditado é o que calculamos na criação da cobrança, não o que o webhook "disser", a menos que batam).

---

## 11. Arquitetura de segurança

### 11.1 Autenticação

- Login por email + senha. Senhas com **Argon2id** (ou bcrypt cost ≥ 12) + salt único. Nunca em texto puro, nunca reversível.
- Sessão via **cookie httpOnly, Secure, SameSite=Lax/Strict** + token de sessão server-side (ou JWT curto + refresh rotacionado). Sem token de auth acessível por JS (mitiga XSS-roubo de sessão).
- Rate limit e lockout progressivo em login (ex.: 5 tentativas → backoff; captcha após N falhas).
- Recuperação de senha por link de uso único, expira em ~30 min, invalida ao usar; não revela se o email existe.

### 11.2 Isolamento de contas — impossível acessar outra conta (anti-IDOR)

- **Toda** consulta de recurso filtra por `user_id` da sessão no servidor: `WHERE id = :id AND user_id = :session_user_id`. Nunca confiar em id vindo do cliente sem o predicado de posse.
- IDs de recurso são **UUID/ULID não sequenciais** (não dá para enumerar `/transacao/123`).
- Autorização **deny-by-default**: cada endpoint declara o papel/posse necessários; ausência de regra = negado.
- Respostas de "não autorizado" e "não existe" são **indistinguíveis** quando relevante (evita oráculo de existência).
- Testes automatizados de IDOR: para cada endpoint que recebe id, um teste tenta acessar recurso de outro usuário e espera `404/403`.

### 11.3 Chave de segurança (PIN 6 dígitos) — autorização de cash-out

- **Distinta da senha de login.** Criada/alterada exige a **senha** atual.
- Armazenada como **hash** (Argon2id/bcrypt), nunca em claro. Nunca logada, nunca retornada.
- Exigida em **todo** cash-out (envio/saque) e em mudanças sensíveis (trocar a própria chave, revogar API key — config).
- **Anti-brute-force:** limite de tentativas (ex.: 5 erros consecutivos → bloqueio temporário do cash-out por X min e exige re-login ou verificação por email). Contador por usuário, persistido (não só em memória).
- Política: 6 dígitos, **bloquear triviais** (000000, 123456, 111111, sequências), opcional. Não é segredo de alta entropia → por isso o rate-limit é a defesa principal, não a complexidade.
- (Pós-MVP) 2FA TOTP como segunda camada para cash-out de alto valor.

### 11.4 KYC e gating

- Cash-in e cash-out **bloqueados** até `kyc_status = aprovado`. Checado **no backend** em toda transação (o frontend esconder o botão não basta).
- Documentos/selfie armazenados criptografados em repouso, acesso restrito e auditado, retenção conforme LGPD.

### 11.5 API de revenda — segurança das chaves

- API keys do usuário: geradas com alta entropia, exibidas **uma vez** na criação, armazenadas como **hash**. Prefixo identificável + sufixo (ex.: `ulp_live_••••1234`) para reconhecimento sem expor a chave.
- Escopos/permissões por chave (ex.: só leitura, só cash-in, etc.) — pelo menos a distinção leitura/transação no MVP.
- Webhooks **do usuário** (saída): assinamos nossos webhooks com HMAC para o usuário verificar; entregamos com retry e backoff; expomos logs de entrega.
- Rate limit por chave. Revogação imediata. Cash-out via API também respeita limites diários e saldo (mesmas regras §8) — a API **não** é um bypass das proteções da UI.

### 11.6 Transporte e dados

- **HTTPS/TLS only**, HSTS. Sem conteúdo misto.
- Segredos (credenciais bspay, chaves de assinatura) em cofre/secret manager, **nunca** no código ou no frontend.
- PII e documentos criptografados em repouso. Princípio do menor privilégio no acesso ao banco.
- Conformidade **LGPD**: base legal, minimização, direito de exclusão (respeitando obrigações de retenção financeira), trilha de consentimento no cadastro.

### 11.7 Validação de entrada e OWASP

- Validação **server-side** de todo input (a do cliente é só UX). Schemas estritos (ex.: zod/equivalente) na borda da API.
- Proteções: SQL injection (queries parametrizadas/ORM), XSS (escape de saída, CSP restritiva), CSRF (SameSite + token anti-CSRF em mutações se usar cookies), clickjacking (`X-Frame-Options/DENY`, `frame-ancestors`).
- Limites de tamanho de payload e de upload (documentos KYC: tipo/tamanho/varredura).

### 11.8 Rate limiting e antifraude

- Rate limit global por IP e por usuário em endpoints sensíveis (login, criar chave de segurança, cash-out, criar cobrança).
- Sinais de fraude: velocidade anormal de transações, múltiplas contas mesmo dispositivo/CPF, valores fora do padrão → flag para revisão no admin; possível "hold" de saldo a liberar.
- **Limite diário** e teto por transação (config) aplicados server-side.

### 11.9 Auditoria

- **Audit log append-only** de toda ação sensível: login, troca de senha/chave de segurança, cash-out, criação/revogação de API key, mudança de dados cadastrais, ações administrativas. Campos: ator, ação, recurso, IP, user-agent, timestamp, resultado.
- Logs **não** contêm segredos (senha, PIN, chave em claro, tokens).

---

## 12. Especificação de telas

Convenção por tela: **Propósito · Layout/Componentes · Estados · Validações · Casos de borda · Acessibilidade**.

### 12.1 Onboarding / KYC (`/onboarding/*`)

**Propósito:** levar o visitante do cadastro até conta verificada apta a transacionar.

**Passos (wizard linear, progresso visível):**
1. **Cadastro:** email, CPF, senha (+ confirmação), aceite de termos/privacidade. Validação: email válido, CPF válido (dígito verificador), senha forte (mín. 8, com critérios), CPF não cadastrado.
2. **Telefone:** entrada + verificação por código (SMS/WhatsApp) — opcional no MVP conforme custo; se ativado, bloqueia avanço.
3. **Dados pessoais:** nome completo, data de nascimento, endereço (se exigido pela política KYC).
4. **Documento:** upload de RG/CNH (frente/verso) — tipo/tamanho validados, preview.
5. **Selfie / liveness:** captura por câmera com instrução; fallback upload.
6. **Em análise:** tela de status; usuário pode sair e voltar; recebe email ao concluir.
7. **Resultado:** aprovado → redireciona ao app com tour rápido; recusado → motivo + reenvio.

**Estados:** rascunho (retomável), em análise, aprovado, recusado, expirado (documento ilegível → reenvio).

**Casos de borda:** abandono no meio (retoma do último passo), documento recusado (loop de reenvio), CPF já em uso (mensagem clara), tentativa de transacionar antes de aprovar (bloqueio com banner).

**Acessibilidade:** labels associadas, foco gerenciado entre passos, mensagens de erro programaticamente associadas, contraste AA.

### 12.2 Início / Dashboard (`/app`)

**Propósito:** visão imediata de saldo, ações rápidas, atividade recente e pendências.

**Componentes:**
- **Card de saldo** (destaque azul): `saldo_disponivel` grande; `saldo_a_liberar` secundário. Botão de ocultar valor (privacidade).
- **Ações rápidas:** Receber · Enviar.
- **Banners de pendência (condicionais):** KYC pendente, chave de segurança não criada, conta suspensa.
- **Últimas 5 transações:** ícone entrada/saída, contraparte, **valor líquido**, status, link para detalhe.
- **Resumo do mês:** entradas, saídas, **taxas pagas**.
- **Sino de alertas** no header.

**Estados:** carregando (skeleton), vazio (sem transações → call-to-action "gere sua primeira cobrança"), erro de carregamento (retry), modo limitado (KYC não aprovado → ações desabilitadas).

**Validações/casos de borda:** valores grandes não quebram layout; saldo a liberar = 0 esconde a linha; offline → estado de erro amigável.

### 12.3 Receber (`/app/receber`)

**Propósito:** gerar cobrança PIX.

**Componentes:**
- **Toggle de modo:** "Valor de face" ↔ "Líquido desejado" (§4.3), com explicação curta.
- Campo de **valor** (máscara BRL) ou opção **valor aberto** (pagador digita).
- **Prévia de taxa em tempo real:** "Pagador paga R$ X · você recebe R$ Y" (calculada pelo backend ou por config espelhada, **confirmada** ao gerar).
- Descrição/identificador opcional (`external_id` amigável).
- Botão **Gerar cobrança**.
- **Resultado:** QR Code + **copia-e-cola** (botão copiar), compartilhar, valor, validade (TTL), e **status ao vivo** (aguardando → pago).

**Estados:** formulário, gerando, cobrança ativa (aguardando), pago (confirmação + atualização de saldo), expirado (regerar), erro.

**Validações:** valor ≥ mínimo (§4.6), ≤ teto; modo líquido recalcula gross-up; valor aberto não permite gross-up (mostra aviso).

**Casos de borda:** pagamento parcial (se a bspay permitir — política: tratar como não pago/estorno conforme contrato), pagamento após expiração (conciliação decide), QR escaneado mas não pago (continua aguardando até TTL).

**Tempo real:** status atualiza via polling leve ou push (SSE/websocket) sem recarregar.

### 12.4 Enviar (`/app/enviar`)

**Propósito:** enviar/sacar PIX, com autorização por chave de segurança.

**Fluxo:**
1. **Destinatário:** input de chave PIX (CPF/CNPJ/email/telefone/aleatória) ou colar QR; ou escolher de **Contatos/Favoritos**.
2. **Nome do recebedor:** como a bspay não consulta DICT, o usuário **digita o nome** (ou vem do contato salvo). Aviso de conferência.
3. **Valor:** `A` (o que o recebedor recebe). Botão "usar saldo total" (`A_max`, §4.4).
4. **Resumo:** Valor · Taxa (percentual+fixa) · **Total debitado**. Tudo recalculado no backend.
5. **Chave de segurança:** 6 dígitos (campo segmentado, masca dígitos). Aviso **"PIX é irreversível"**.
6. **Confirmação:** envia; tela de processamento → comprovante (sucesso) ou erro (falha/estorno).
7. **Salvar contato?** após sucesso, oferece salvar chave+nome em Favoritos.

**Estados:** formulário, validando destinatário, resumo, aguardando chave, processando, sucesso (comprovante), falha (com motivo e estorno confirmado), bloqueado (chave de segurança errada N vezes → cooldown).

**Validações (todas reforçadas no backend):** `A > 0`, `A + taxa ≤ saldo`, `≤ limite diário`, `≤ teto por transação`, chave de segurança correta, conta verificada e não suspensa, formato de chave PIX válido.

**Casos de borda:** saldo muda entre abrir a tela e confirmar (revalida no submit), duplo submit (idempotency key — §10.2), chave de segurança não criada ainda (redireciona para criar), bspay indisponível (transação fica `PROCESSING` com mensagem "em processamento"; não debita em duplicidade), recebedor = própria chave (saque — permitido).

### 12.5 Extrato (`/app/extrato`)

**Propósito:** histórico completo e auditável.

**Componentes:**
- Lista cronológica paginada/infinita.
- **Filtros:** tipo (entrada/saída), período (presets + custom), status, busca por valor/descrição/contraparte.
- Cada linha: data/hora, tipo, contraparte, **bruto · taxa · líquido**, status (badge).
- **Detalhe** (`/app/extrato/:id`): todos os campos, IDs (transação, endToEnd), **comprovante** (PDF/imagem) para baixar/compartilhar.
- **Exportar** período em CSV/PDF.

**Estados:** carregando, vazio (sem resultados para filtro), erro, exportando.

**Validações/borda:** período custom inválido (fim < início), exportações grandes (geração assíncrona + aviso), fuso horário consistente (America/Sao_Paulo).

### 12.6 Relatórios (`/app/relatorios`)

**Propósito:** visão analítica.

**Componentes:**
- Gráfico **entradas × saídas** por período (dia/semana/mês).
- **Total de taxas pagas** no período.
- Volume movimentado, ticket médio, **saldo ao longo do tempo**.
- Seletor de período + exportar.

**Estados:** carregando, vazio, erro. **Borda:** períodos sem dados mostram zero, não quebram o gráfico.

### 12.7 Configurações (`/app/config/*`)

**Sub-rotas:**

- **Perfil & KYC (`/perfil`):** dados cadastrais, status de verificação, reenvio de documento, foto. Edição de campos sensíveis pode reabrir verificação.
- **Segurança (`/seguranca`):** trocar senha (exige senha atual); **criar/alterar chave de segurança** (exige senha); ver/encerrar **sessões ativas**; histórico de acessos; (pós-MVP) 2FA.
- **API (`/api`):** gerar/revogar **API keys** (mostra a chave **uma vez**), configurar **webhook URL** + ver segredo de assinatura, **logs de chamadas/entregas**, link para docs da nossa API.
- **Chaves PIX & conta (`/chaves`):** chave(s) PIX de recebimento, conta bancária para saque, limites diários (ajuste até o teto do admin).

**Estados/borda:** revogar a última API key (confirmação), trocar chave de segurança com tentativas erradas (cooldown), encerrar a sessão atual (logout).

### 12.8 Contatos / Favoritos (`/app/contatos`)

**Propósito:** reduzir digitação e erro em envios.

**Componentes:** lista (nome, chave mascarada, banco se conhecido), adicionar/editar/excluir, usar em "Enviar". Salvo automaticamente após um envio bem-sucedido (opt-in).

**Borda:** chave duplicada (mescla/avisa), contato com chave inválida no momento do envio (revalida).

### 12.9 Suporte / Ajuda (`/app/ajuda`)

**Propósito:** autoatendimento + canal de contato.

**Componentes:** FAQ/central de ajuda, abrir ticket (assunto, descrição, anexos), status de tickets. (Chat ao vivo pós-MVP.)

### 12.10 Alertas (sino no header)

Dropdown leve: PIX recebido, envio concluído/falho, KYC aprovado/recusado, avisos de segurança (novo login). **Não** é central completa. Marcar como lido. Emails transacionais cobrem o resto.

---

## 13. Componentes de UI transversais e design system

- **Paleta (Clean Light):** fundo `#f5f8fc`, superfície `#ffffff`, primária `#0b3d91` (gradiente para `#1857c4` no card de saldo), texto `#0f172a`, secundário `#64748b`, linha `#e6ebf2`, sucesso/entrada `#0a9a5a`, erro `#dc2626`.
- **Tipografia:** sistema (`-apple-system, system-ui`), hierarquia clara, saldo em peso 800.
- **Componentes base:** Botão (primário/secundário/perigo), Input com máscara monetária e de chave PIX, Campo de PIN segmentado (6 dígitos), Card, Badge de status, Tabela/lista de transações, Skeleton loaders, Toast, Modal/Sheet (sheet no mobile), Banner de pendência, Dropdown de alertas, Gráficos (entradas×saídas, saldo no tempo).
- **Responsividade:** breakpoint principal ~1024px (sidebar ↔ bottom-nav). Mobile-first nos componentes; toques ≥ 44px.
- **Acessibilidade:** contraste AA, navegação por teclado, foco visível, ARIA em modais/alertas, mensagens de erro associadas, `prefers-reduced-motion`.
- **Estados padrão por tela:** loading (skeleton), vazio (com CTA), erro (com retry), sucesso. Todo dado assíncrono cobre os quatro.
- **Formato:** moeda sempre `pt-BR`/BRL; datas em America/Sao_Paulo; valores mascarados no input.

---

## 14. Contratos de integração (fronteira — detalhe em specs próprias)

### 14.1 bspay (server-side apenas)

| Operação | Endpoint bspay | Uso |
|---|---|---|
| Token | `criar-token-de-acesso` | Auth nas chamadas |
| Saldo house | `consultar-saldo` | Conciliação macro |
| Cobrança (cash-in) | `create-qrcode` | Gerar QR/copia-e-cola |
| Pagamento (cash-out) | `fazer-um-pagamento` | Enviar/sacar (`creditParty` fornecido por nós) |
| Consulta | `consultar-transação` | Conciliação/retry |
| Webhook pago | `evento-de-pagamento` | Confirma cash-in (idempotente) |
| Webhook cash-out | `evento-de-transferência-cash-out` | Confirma/falha cash-out (idempotente) |

Notas: sem endpoint DICT → nome do recebedor é digitado. `split` existe na bspay mas **fora de escopo** no MVP.

### 14.2 Nossa API de revenda (para usuários — spec própria)

No nível de contrato: autenticação por API key (hash), escopos, endpoints espelhando cash-in/cash-out/consulta, webhooks assinados (HMAC) para o usuário, rate limit por chave, **mesmas** regras de saldo/limite/idempotência da UI.

---

## 15. Requisitos não-funcionais

- **Performance:** dashboard interativo < 2s em 3G rápido; ações de transação com feedback imediato (otimista onde seguro, confirmação real do backend).
- **Disponibilidade:** degradação graciosa quando a bspay estiver lenta/indisponível (transações ficam `PROCESSING`, nunca duplicam).
- **Observabilidade:** logs estruturados, métricas (taxa de sucesso de cash-in/out, latência bspay, divergências de conciliação), alertas operacionais. Sem PII/segredos em logs.
- **Conciliação:** job recorrente valida invariantes §9.2 e alerta divergências.
- **Backups/retenção:** backups do banco; retenção de documentos KYC e transações conforme exigência legal/LGPD.
- **Conformidade:** LGPD; boas práticas de PIX/Bacen aplicáveis ao papel de subadquirente/revenda (a responsabilidade regulatória primária é do PSP bspay; documentar o enquadramento com jurídico).

---

## 16. Matriz de garantias de segurança (rastreabilidade do pedido)

| Ameaça | Mitigação | Seção |
|---|---|---|
| Sacar mais do que tem | Débito atômico com trava + `CHECK saldo>=0` + reserva antes da bspay + ledger | §8, §9 |
| Depósito duplicado | Idempotência de webhook (`provider_event_id` único) + crédito só em processamento idempotente | §10 |
| Cash-out duplicado (duplo submit/retry) | Idempotency key na criação + `external_id` determinístico na bspay | §10.2 |
| Acessar outra conta (IDOR) | Predicado de posse server-side + IDs não sequenciais + deny-by-default + testes | §11.2 |
| Roubo de sessão | Cookie httpOnly/Secure/SameSite, sem token em JS, rotação de refresh | §11.1 |
| Força bruta na chave de 6 dígitos | Rate limit + lockout persistido + bloquear PINs triviais | §11.3 |
| Transacionar sem KYC | Gating server-side em toda transação | §11.4 |
| Abuso/bypass via API | Hash de chave, escopos, rate limit, mesmas regras de saldo/limite | §11.5 |
| Webhook forjado | Assinatura/HMAC/allowlist + cruzar valor com transação criada | §10.4 |
| Injeção/XSS/CSRF | Validação server-side, queries parametrizadas, CSP, anti-CSRF | §11.7 |
| Adulteração do ledger | Append-only + (opcional) encadeamento por hash + conciliação | §9 |

---

## 17. Escopo MVP vs futuro

**MVP:** onboarding/KYC, dashboard, receber (toggle face/líquido), enviar/sacar com chave de segurança, extrato + comprovante + export, relatórios, configurações (perfil/segurança/API/chaves), contatos/favoritos, limites diários, suporte (FAQ + ticket), alertas (sino) + emails transacionais, toda a camada de segurança e ledger.

**Futuro:** agendamento de PIX, central de notificações completa, 2FA TOTP, auto-fill de nome por DICT (se a bspay/PSP passar a oferecer), split de pagamento, chat de suporte ao vivo, app mobile nativo, escopos avançados de API.

---

## 18. Questões em aberto

1. **Custo bspay real (percentual/fixo) por direção** — necessário do contrato comercial para calibrar margem (§4.5). Não bloqueia o design; entra como config.
2. **Verificação de telefone no cadastro** — incluir no MVP depende de custo de SMS/WhatsApp (§12.1, passo 2).
3. **Política de pagamento parcial/expirado** no cash-in — confirmar comportamento da bspay (§12.3).
4. **Janela de "saldo a liberar"** — existe retenção/hold em depósitos? Definir política (D+0 vs janela antifraude).
5. **Enquadramento regulatório** da revenda (subadquirência) — alinhar com jurídico.

---

*Fim do spec. Próximo passo: plano de implementação (skill writing-plans), provavelmente decomposto em: (a) fundação backend + ledger + segurança, (b) onboarding/KYC, (c) receber, (d) enviar, (e) extrato/relatórios, (f) configurações/API. Cada um com seu plano.*
