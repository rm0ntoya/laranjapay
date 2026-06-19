# Receber Multi-moeda (PIX + Cripto) — Design

**Data:** 2026-06-19
**Status:** Aprovado (aguardando plano)
**Contexto:** Unifica a escolha de moeda no fluxo de cobrança, estilo BSPay (ver imagens de referência). Substitui o seletor cripto separado e simplório por uma experiência única e polida.

## Decisões fechadas

1. **Superfície única:** o `ReceiveModal` (botão "Receber" do menu) vira o fluxo único. `/app/receber` e `/app/cripto/receber` passam a abrir/redirecionar para ele.
2. **Seletor de moeda** no topo (estilo BSPay): popover com toggle **Fiat | Cripto**, busca e lista.
3. **Fiat** = só BRL → fluxo PIX atual (intocado).
4. **Cripto** = lista de ativos → rede → tipo de recebimento → valor → gerar.
5. **Dois modos cripto:** `Carteira fixa` (endereço reutilizável, qualquer valor) e `Cobrança` (valor fixo em formato cripto).
6. **Resultado:** endereço + QR (+valor se cobrança). PIX mantém polling de "pago"; cripto mostra endereço/QR + "aguardando depósito" (crédito cai via webhook, sem transição de sucesso ao vivo nesta iteração).

## UX (pro max — fiel à referência)

### Seletor de moeda
- Campo "Selecione a moeda" mostrando ativo escolhido (ícone colorido + símbolo + saldo, ex. "USDT — $0,00").
- Clique abre **popover animado** (framer-motion: fade+scale+slide) ancorado ao campo.
- Cabeçalho do popover: título "Moeda" + **segmented toggle Fiat/Crypto** (pílula deslizante com `layoutId`).
- Campo de busca com ícone de lupa, filtra por nome/símbolo.
- Lista com rows: avatar circular do ativo (cor da marca), nome em destaque, "SÍMBOLO — saldo", radio à direita (preenchido verde quando selecionado).
- Fiat: "Real brasileiro — BRL". Crypto: ativos do registry agrupados, com ícones por símbolo.

### Sub-formulário cripto
- **Rede:** 1 rede → card fixo (ícone + nome + badge do símbolo); várias → seletor de chips/dropdown.
- **Tipo de recebimento:** segmented `Carteira fixa | Cobrança` (mesma pílula deslizante).
- **Valor (modo Cobrança):**
  - Display grande centralizado no formato do ativo (ex. `0,0000000000 BTC`), casas = `decimals` do registry.
  - **Chips de incremento** por ativo (ex. BTC: +0,00001 / +0,00005 / +0,0001 / +0,0005). Tabela de incrementos por faixa de decimais no registry/config.
  - Valor pode ficar **em branco** (some o erro; mas em Cobrança exige > 0 para gerar).
  - Linha de meta: "Taxa de transferência: X%" e, se aplicável, "Taxa mínima".
- **Descrição:** input opcional (igual PIX).
- Botão: "Gerar pagamento" (carteira fixa) / "Gerar cobrança" (cobrança), com `ButtonLoadingContent` no loading.

### Resultado
- Card com QR (lib `qrcode` sobre o endereço/payload), endereço copia-e-cola, valor (se cobrança), aviso de rede ("envie só X pela rede Y").

## Backend

- **Estender `BspayClient.createCryptoDeposit`** para aceitar `amount?: string` (modo cobrança). `/v2/transactions/cashin` aceita `amount`. Sem amount = comportamento atual.
- **Service `crypto-wallet.ts`:**
  - `requestDeposit` (já existe) — carteira fixa (static wallet).
  - **novo `requestCryptoCharge(db, bspay, { userId, asset, network, amountHuman, descricao })`** — chama `createCryptoDeposit` com amount, persiste `crypto_transactions` (direcao `deposit`, estado `pending`/`confirming`, `amountBaseUnits`, address, externalId), devolve `{ address, amountHuman, bspayRef }`.
- **Server functions** (`crypto.functions.ts`): adicionar `requestCryptoChargeFn`. `requestDepositFn` já existe.
- Registry: tabela de incrementos sugeridos por ativo (`quickAdd: string[]`) — opcional por símbolo, com fallback por `decimals`.

## Componentes (decomposição)

- `CurrencySelector.tsx` — campo + popover (Fiat/Crypto toggle, busca, lista). Recebe `value`, `onChange(selection)`, lista de ativos + saldos. Sem lógica de negócio.
- `CryptoReceiveForm.tsx` — rede + tipo + valor (com chips) + descrição + gerar. Usa server fns.
- `CryptoAmountInput.tsx` — display grande + chips de incremento, formato por ativo (base units via `assets.ts`).
- `ReceiveModal` (TransferModals) — orquestra: seletor no topo; abaixo, fluxo PIX (fiat) ou `CryptoReceiveForm` (cripto).
- `/app/receber` e `/app/cripto/receber` → redirecionam (abrir modal) ou thin wrapper.

## Não-objetivos (YAGNI)

- Sem MXN/outras fiat (só BRL).
- Sem confirmação ao vivo de depósito cripto no modal (crédito via webhook; saldo aparece na carteira).
- Sem conversão na tela de receber (já existe em /app/cripto/converter).

## Testes

- `assets.ts`: incrementos/quickAdd por ativo; formatação de valor cripto (reuso `toBaseUnits`/`fromBaseUnits`).
- `crypto-wallet.test.ts`: `requestCryptoCharge` (persiste tx com amount, chama bspay com amount, idempotência).
- `bspay/real.test.ts`: `createCryptoDeposit` com amount envia campo `amount`.
- Componentes: smoke via build/typecheck; verificação visual manual no dev server.
