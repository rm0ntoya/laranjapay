// Movido para tools/btc-wallet/ — este arquivo nunca chegou a rodar: as dependências
// (bip39, bip32, tiny-secp256k1, bitcoinjs-lib) não estavam instaladas em lugar nenhum.
//
// Elas ficam fora do package.json do gateway de propósito: tiny-secp256k1 tem binding
// nativo/WASM e não vale arriscar o build de produção da Vercel por uma ferramenta de CLI.
//
//   node tools/btc-wallet/index.js --selftest      confere contra o vetor oficial do BIP84
//   node tools/btc-wallet/index.js --testnet       gera uma carteira de teste
//   node tools/btc-wallet/index.js                 gera uma carteira mainnet
//
// Ver tools/btc-wallet/README.md.
console.log('movido → node tools/btc-wallet/index.js  (veja tools/btc-wallet/README.md)');
