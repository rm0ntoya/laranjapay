# btc-wallet

Gerador e verificador de carteira Bitcoin **BIP39 + BIP84** (Native SegWit, `bc1...`).
Sucessor do `bit.js` da raiz, que nunca rodou — nenhuma das dependências estava instalada.

Fica **fora do `package.json` do gateway** de propósito: `tiny-secp256k1` tem binding
nativo/WASM e não vale arriscar o build de produção da Vercel por uma ferramenta de CLI.
Tem `node_modules` próprio (`npm install` dentro desta pasta).

## Uso

```bash
node index.js --selftest                 # confere contra o vetor de teste oficial do BIP84
node index.js --testnet                  # carteira de teste (tb1...), moedas sem valor
node index.js                            # carteira mainnet
node index.js --words 24 --addresses 10
node index.js --passphrase "..."         # 25ª palavra do BIP39
node index.js --from-mnemonic "..."      # recuperação: re-deriva de uma seed existente
node index.js --show                     # imprime segredos na tela (leia o aviso abaixo)
```

## Segurança

- **Por padrão nada de secreto vai pra tela.** A seed e as chaves privadas são gravadas num
  JSON com permissão `600`; o terminal mostra só endereço, `zpub` e fingerprint. Terminal vai
  parar em histórico de shell, scrollback, log de CI e transcrição de sessão — lugar nenhum
  pra uma seed que vai guardar dinheiro.
- `carteira-*.json` está no `.gitignore`. Não tire de lá.
- Pra valor real, gere numa máquina offline. Um servidor com acesso à internet que já viu a
  seed deve ser tratado como comprometido.
- `--show` existe pra conveniência em testnet. Em mainnet, considere a seed queimada depois.

## Por que BIP84 e não o default do bitcoinjs

O bitcoinjs usa as versões estendidas do BIP44 (`xpub`/`xprv`). Num contexto BIP84 isso faz
carteiras como Sparrow e BlueWallet importarem com o script errado e mostrarem endereços
`1...` em vez de `bc1...`. Este script força as versões corretas: `zpub`/`zprv` em mainnet e
`vpub`/`vprv` em testnet.

## O `zpub` e o modelo watch-only

O `xpub da conta` que o script imprime (`m/84'/0'/0'`) deriva **todos** os endereços de
recebimento e **não** consegue gastar. É exatamente isso — e só isso — que um gateway
autocustodial deve receber do vendedor: dá pra gerar um endereço por cobrança e observar a
chain, sem nunca ter poder sobre o dinheiro. É como o BTCPay Server funciona.

## Correções em relação ao `bit.js` original

| problema | correção |
|---|---|
| dependências não instaladas — o script nunca rodou | `package.json` próprio, isolado do gateway |
| `child.publicKey.toString("hex")` imprimia `48,101,...` | `publicKey` é `Uint8Array`; passa por `Buffer.from` |
| `xpub` com versão do BIP44 em carteira BIP84 | versões `zpub`/`vpub` corretas |
| seed e WIF direto no stdout | arquivo `600` por padrão, `--show` opt-in |
| um endereço só, índice 0 | N endereços, cadeias externa e de troco |
| sem validação de mnemônico na recuperação | `validateMnemonic` (checksum BIP39) |
| nenhuma verificação de correção | `--selftest` contra o vetor oficial do BIP84 |
