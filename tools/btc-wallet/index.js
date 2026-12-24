#!/usr/bin/env node
/**
 * Carteira Bitcoin BIP39 + BIP84 (Native SegWit, bc1...) — geração, recuperação e verificação.
 *
 * Isolado do gateway de propósito: `tiny-secp256k1` tem binding nativo/WASM e não deve entrar
 * no package.json do LaranjaPay só por causa de uma ferramenta de linha de comando.
 *
 * ⚠️  A chave privada e a seed geradas aqui são o CONTROLE TOTAL do dinheiro. Por padrão este
 *     script NÃO imprime segredo nenhum na tela: grava num arquivo com permissão 600 e mostra
 *     só os dados públicos. Terminal costuma ir parar em histórico, scrollback, log de CI e
 *     transcrição de sessão — lugar nenhum pra uma seed que vai guardar dinheiro de verdade.
 *
 * Uso:
 *   node index.js                          gera carteira nova (mainnet), segredos em arquivo 600
 *   node index.js --testnet                idem, em testnet (tb1...)
 *   node index.js --words 24               seed de 24 palavras (default 12)
 *   node index.js --addresses 10           quantos endereços de recebimento listar (default 5)
 *   node index.js --passphrase "..."       passphrase BIP39 (25ª palavra)
 *   node index.js --show                   imprime os segredos na tela (só se souber o risco)
 *   node index.js --from-mnemonic "..."    re-deriva a partir de uma seed existente
 *   node index.js --selftest               confere contra o vetor de teste oficial do BIP84
 */
import { writeFileSync } ccc'node:fs';
import { resolve } from 'node:path';
import * as bip39 from 'bip39';
import { BIP32Factory } from 'bip32';
import * as ecc from 'tiny-secp256k1';
import * as bitcoin from 'bitcoinjs-lib';

const bip32 = BIP32Factory(ecc);

/** Versões estendidas do BIP84 (zpub/zprv e vpub/vprv). O default do bitcoinjs é o do BIP44
 *  (xpub/xprv); usar xpub num contexto BIP84 faz carteira (Sparrow, BlueWallet) importar com
 *  o script errado e mostrar endereços 1... em vez de bc1... */
const NETWORKS = {
  mainnet: {
    ...bitcoin.networks.bitcoin,
    bip32: { public: 0x04b24746, private: 0x04b2430c }, // zpub / zprv
    coinType: 0,
    label: 'mainnet',
  },
  testnet: {
    ...bitcoin.networks.testnet,
    bip32: { public: 0x045f1cf6, private: 0x045f18bc }, // vpub / vprv
    coinType: 1,
    label: 'testnet',
  },
};

function parseArgs(argv) {
  const a = { addresses: 5, words: 12 };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--testnet') a.testnet = true;
    else if (k === '--show') a.show = true;
    else if (k === '--selftest') a.selftest = true;
    else if (k === '--words') a.words = Number(argv[++i]);
    else if (k === '--addresses') a.addresses = Number(argv[++i]);
    else if (k === '--passphrase') a.passphrase = argv[++i];
    else if (k === '--from-mnemonic') a.fromMnemonic = argv[++i];
    else if (k === '--out') a.out = argv[++i];
    else throw new Error(`argumento desconhecido: ${k}`);
  }
  if (![12, 15, 18, 21, 24].includes(a.words)) throw new Error('--words: use 12, 15, 18, 21 ou 24');
  if (!Number.isInteger(a.addresses) || a.addresses < 1 || a.addresses > 100) {
    throw new Error('--addresses: use um inteiro de 1 a 100');
  }
  return a;
}

function p2wpkhAddress(node, network) {
  // bip32 v5 devolve Uint8Array; bitcoinjs-lib v6 exige Buffer.
  return bitcoin.payments.p2wpkh({ pubkey: Buffer.from(node.publicKey), network }).address;
}

/** Deriva a conta 0 do BIP84 (m/84'/coin'/0') e os endereços das cadeias externa e de troco. */
function derive(mnemonic, { network, passphrase = '', addresses = 5 }) {
  if (!bip39.validateMnemonic(mnemonic)) {
    throw new Error('mnemônico inválido (palavra fora da wordlist ou checksum errado)');
  }
  const seed = bip39.mnemonicToSeedSync(mnemonic, passphrase);
  const root = bip32.fromSeed(seed, network);
  const accountPath = `m/84'/${network.coinType}'/0'`;
  const account = root.derivePath(accountPath);

  const receiving = [];
  const change = [];
  for (let i = 0; i < addresses; i++) {
    const r = account.derive(0).derive(i);
    receiving.push({ path: `${accountPath}/0/${i}`, address: p2wpkhAddress(r, network), wif: r.toWIF() });
    const c = account.derive(1).derive(i);
    change.push({ path: `${accountPath}/1/${i}`, address: p2wpkhAddress(c, network), wif: c.toWIF() });
  }

  return {
    network: network.label,
    mnemonic,
    passphrase: passphrase || null,
    accountPath,
    // O zpub é a peça do modelo watch-only: dá pra derivar todos os endereços de recebimento
    // e NÃO dá pra gastar. É isso (e só isso) que um gateway autocustodial deve receber.
    accountXpub: account.neutered().toBase58(),
    rootFingerprint: Buffer.from(root.fingerprint).toString('hex'),
    receiving,
    change,
  };
}

/** Vetor de teste oficial do BIP84 (github.com/bitcoin/bips/blob/master/bip-0084.mediawiki).
 *  Se isto passa, a derivação está correta de ponta a ponta: BIP39 → seed → BIP32 → P2WPKH. */
function selftest() {
  const MNEMONIC = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
  const esperado = {
    accountXpub: 'zpub6rFR7y4Q2AijBEqTUquhVz398htDFrtymD9xYYfG1m4wAcvPhXNfE3EfH1r1ADqtfSdVCToUG868RvUUkgDKf31mGDtKsAYz2oz2AGutZYs',
    addr0: 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu',
    wif0: 'KyZpNDKnfs94vbrwhJneDi77V6jF64PWPF8x5cdJb8ifgg2DUc9d',
    addr1: 'bc1qnjg0jd8228aq7egyzacy8cys3knf9xvrerkf9g',
    change0: 'bc1q8c6fshw2dlwun7ekn9qwf37cu2rn755upcp6el',
  };
  const w = derive(MNEMONIC, { network: NETWORKS.mainnet, addresses: 2 });
  const obtido = {
    accountXpub: w.accountXpub,
    addr0: w.receiving[0].address,
    wif0: w.receiving[0].wif,
    addr1: w.receiving[1].address,
    change0: w.change[0].address,
  };

  let falhas = 0;
  console.log('vetor de teste oficial do BIP84:\n');
  for (const k of Object.keys(esperado)) {
    const ok = obtido[k] === esperado[k];
    if (!ok) falhas++;
    console.log(`  ${ok ? '✅' : '❌'} ${k.padEnd(13)} ${obtido[k]}`);
    if (!ok) console.log(`     ${''.padEnd(13)} esperado: ${esperado[k]}`);
  }

  // Mnemônico inválido tem que ser recusado — checksum do BIP39 existe pra pegar erro de digitação.
  let recusou = false;
  try { derive('abandon '.repeat(11) + 'abandon', { network: NETWORKS.mainnet, addresses: 1 }); }
  catch { recusou = true; }
  if (!recusou) falhas++;
  console.log(`  ${recusou ? '✅' : '❌'} ${'checksum'.padEnd(13)} mnemônico com checksum errado é recusado`);

  console.log(falhas === 0 ? '\n✅ derivação correta\n' : `\n❌ ${falhas} falha(s)\n`);
  return falhas === 0;
}

function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.selftest) {
    process.exit(selftest() ? 0 : 1);
  }

  const network = args.testnet ? NETWORKS.testnet : NETWORKS.mainnet;
  const mnemonic = args.fromMnemonic
    ? args.fromMnemonic.trim().replace(/\s+/g, ' ')
    : bip39.generateMnemonic((args.words / 3) * 32);

  const w = derive(mnemonic, {
    network,
    passphrase: args.passphrase ?? '',
    addresses: args.addresses,
  });

  console.log(`\n=== CARTEIRA BITCOIN (BIP84 / Native SegWit) — ${w.network} ===`);
  if (network.label === 'testnet') console.log('rede de teste: essas moedas não valem nada');
  console.log(`\nderivação ....... ${w.accountPath}`);
  console.log(`fingerprint ..... ${w.rootFingerprint}`);
  console.log(`xpub da conta ... ${w.accountXpub}`);
  console.log('   ↑ é isto que se entrega a um sistema watch-only: deriva endereço, não gasta.');

  console.log('\nendereços de recebimento:');
  for (const r of w.receiving) console.log(`  ${r.path.padEnd(20)} ${r.address}`);
  console.log('\nendereços de troco:');
  for (const c of w.change) console.log(`  ${c.path.padEnd(20)} ${c.address}`);

  if (args.show) {
    console.log('\n⚠️  SEGREDOS (ficam no histórico do terminal — trate como comprometidos):');
    console.log(`  seed ...... ${w.mnemonic}`);
    if (w.passphrase) console.log(`  passphrase  ${w.passphrase}`);
    console.log(`  WIF [0] ... ${w.receiving[0].wif}`);
  } else if (!args.fromMnemonic) {
    const file = resolve(args.out ?? `carteira-${network.label}-${Date.now()}.json`);
    writeFileSync(file, JSON.stringify(w, null, 2), { mode: 0o600 });
    console.log(`\n🔐 seed e chaves privadas gravadas em (permissão 600):\n   ${file}`);
    console.log('   Anote a seed em papel, apague o arquivo e NUNCA a digite num site.');
  }

  console.log('\nConfira a derivação a qualquer momento: node index.js --selftest\n');
}

try {
  main();
} catch (e) {
  console.error(`erro: ${e.message}`);
  process.exit(1);
}
