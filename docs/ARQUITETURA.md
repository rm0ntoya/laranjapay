# Arquitetura

## Visão geral

```
Navegador / PWA ──► server functions (src/lib/api) ─┐
Integrador / app ─► /api/v2/*                       ├─► services ──► Postgres
Provedores ───────► /api/webhook/*                  │      │
AWS EventBridge ──► /api/cron/*  ───────────────────┘      └──► adapters (src/lib/payments)
                                                                    │
                                              OnlyUp · GGPix · Asaas · Efí
```

| Camada | Pasta | Responsabilidade |
|---|---|---|
| Entrada | `src/routes`, `src/lib/api` | Validar entrada, autenticar, chamar o service |
| Negócio | `src/services` | Regras, transações de banco, orquestração |
| Domínio | `src/domain` | Funções puras, sem banco nem rede |
| Provedores | `src/lib/payments` | Traduzir cada provedor para uma interface comum |
| Dados | `src/db/schema` | Definição das tabelas |

Os services dependem da interface `PixProvider` (`src/lib/payments/types.ts`), não de um provedor específico.

## Dinheiro

Internamente, todo valor é um **inteiro em centavos**; as colunas terminam em `Cents`. A API pública recebe e devolve valores em reais, e a conversão acontece na borda.

### Ledger

`src/services/ledger.ts` é o ponto central de movimentação de saldo.

- `contas` guarda o saldo disponível total e o saldo de cada carteira.
- `transacoes` é o que aparece no extrato.
- `ledger_entries` guarda os lançamentos.
- Uma restrição do banco (`saldo_wallets_sum_total`) exige que a soma das carteiras seja igual ao total.
- Créditos são idempotentes por `idempotencyKey` única. Webhook repetido não credita duas vezes.
- O saldo pode ficar negativo em estorno ou chargeback, quando o vendedor já sacou.

### Carteiras

Cada carteira corresponde a um provedor e só pode sacar o que ela mesma recebeu.

| Código interno | Nome na API | Rótulo | Uso |
|---|---|---|---|
| `onlyup` | `principal` | PIX Principal | Pix |
| `ggpix` | `secundaria` | PIX Plus | Pix e tesouraria |
| `asaas` | `terciaria` | PIX Turbo | Pix, boleto, cartão e chave temporária |
| `efi` | não exposta | | Chave Pix temporária |

Para converter o provedor gravado no banco em carteira, use sempre `walletFromProvider`. Reimplementar esse mapeamento já causou erro de roteamento de saldo.

### Taxas

Cada direção (entrada e saída) tem um percentual em basis points e um valor fixo em centavos. O percentual é arredondado para cima.

`resolveFeeConfig` procura nesta ordem:

1. taxa individual do usuário naquela carteira, campo a campo;
2. taxa da carteira;
3. taxa global;
4. padrão do código: 2% + R$ 0,50.

Cartão, WhatsApp e chave Pix temporária têm tabelas de taxa próprias.

## Fluxos

### Receber Pix

1. O vendedor, o checkout ou a API cria a cobrança.
2. O adapter da carteira gera o QR Code no provedor.
3. O pagador paga e o provedor chama `/api/webhook/<provedor>/<token>`.
4. O handler valida a origem e chama o service da cobrança.
5. O ledger credita o líquido (valor menos taxa).
6. Após o commit saem notificações, analytics e o webhook para o integrador.

### Enviar Pix e sacar

1. O sistema confere KYC, saldo da carteira e limite diário.
2. O ledger debita **antes** de chamar o provedor.
3. O provedor confirma ou recusa por webhook.
4. Em caso de falha, o débito é revertido.

Desativar uma carteira no admin bloqueia só a entrada de dinheiro. O saldo que já existe continua podendo sair.

### Cartão

Cartão **não** aparece em `transacoes` no momento da venda. Ele vive em `card_cobrancas`:

```
pending ──► confirmed ──► received ──► liberado
            aprovado      liquidado     cron credita o saldo
                          na Asaas      e cria a transação
```

- A liquidação na Asaas leva cerca de 32 dias sem antecipação. Depois há um período de retenção configurável.
- Quem credita é o cron `card-balance-release`. Se ele parar, o saldo do cartão nunca é liberado.
- Para ver vendas no cartão, consulte `card_cobrancas`, `/app/vendas-cartao` ou `/admin/vendas-cartao`.

### Boleto

Emitido pela Asaas e guardado em `boleto_cobrancas`. O crédito acontece no webhook de pagamento. Lembretes saem pelo cron `boleto-reminders`.

### Chave Pix temporária

Chaves aleatórias são criadas com antecedência em um pool, emprestadas por sessão (20 minutos por padrão) e apagadas depois. Existem duas implementações paralelas, Asaas e Efí. Cada uma precisa de **duas** liberações: a variável de ambiente (`TEMP_PIX_KEY_ENABLED` ou `EFI_PIX_KEY_ENABLED`) e o botão no admin.

### Fluxos e funis do Telegram

- **Fluxos** (`src/services/flow`): editor visual. Os nós são início, mensagem, condição por botão, criar Pix, enviar Pix, aguardar pagamento e entregar acesso. Cada execução é persistida, então pode esperar um pagamento e continuar. O limite é de 200 passos por caminhada.
- **Funis** (`src/services/funnels`): vendas com upsell, downsell, assinatura, entrega automática e modo IA.

## Autenticação

| Quem | Mecanismo |
|---|---|
| Usuário no site | Cookie `ultrapay_session` selado, com validade deslizante |
| PWA instalado | O mesmo cookie, com 90 dias |
| App mobile | JWT de 15 minutos e refresh token rotativo de 30 dias |
| Integrador | OAuth2 client credentials, token opaco de 1 hora |
| Cron | `Authorization: Bearer $CRON_SECRET` ou assinatura QStash |
| Webhook de provedor | Token na URL e, conforme o provedor, HMAC, cabeçalho ou assinatura |

Páginas de admin passam por `adminMiddleware`. No acesso de suporte, a sessão assume o usuário e guarda o admin real em `impersonatorId`; dura 1 hora e fica registrada na auditoria. As ações feitas nesse modo são reais.

## Proteções

- Senhas e segredos de API com Argon2id; tokens guardados como hash.
- Credenciais de provedores e chaves de assinatura cifradas com AES-256-GCM.
- 2FA por TOTP e PIN de segurança.
- `ssrf-guard` impede webhook para endereços internos.
- Saque pela API exige HMAC, timestamp e nonce de uso único.
- O número e o CVV do cartão não são devolvidos ao cliente.

O rate limit de `src/lib/server/rate-limit.ts` fica em memória, então vale por instância, não para a aplicação inteira.

## Credenciais dos provedores

`getCredential` lê primeiro a tabela `provider_credentials` (editável em `/admin/integracoes`) e, se não houver, a variável de ambiente. O mapa completo está em `ENV_VAR_MAP`, em `src/services/provider-credentials.ts`.

## Convenções

- I/O externo (push, e-mail, analytics) fica **fora** de transações de banco. O service devolve o dado e quem chamou dispara após o commit.
- Em aritmética de data com parâmetro, use cast explícito: `date + ${n}::int`. Sem ele a query passa nos testes locais e falha em produção.
- Nenhum dado pessoal vai para o analytics.
- `src/routeTree.gen.ts` é gerado. Não edite à mão.
