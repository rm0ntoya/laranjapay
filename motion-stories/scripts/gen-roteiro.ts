import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {TY} from '../src/yt/lib/timings-yt';
import {ROTEIRO} from '../src/yt/lib/roteiro';
import {formatClock} from '../src/lib/format';

const FPS = 30;

const linhas = ROTEIRO.map((beat) => {
  const cena = TY[beat.cena];
  const ini = formatClock(cena.start / FPS);
  const fim = formatClock((cena.start + cena.dur) / FPS);
  const palavras = beat.fala.trim().split(/\s+/).length;
  const densidade = (palavras / (cena.dur / FPS)).toFixed(1);
  return `| ${ini}–${fim} | ${beat.cena.toUpperCase()} | ${beat.fala} | ${densidade} |`;
});

const md = `# Roteiro de narração — Créditos Infinitos Lovable (YouTube)

Gerado por \`npm run roteiro\` a partir de \`src/yt/lib/timings-yt.ts\` +
\`src/yt/lib/roteiro.ts\`. **Não editar à mão** — editar a fonte e regerar.

Vídeo: 1920x1080, 30fps, ${formatClock(4500 / FPS)} de duração. O render sai mudo.

| Tempo | Cena | Fala | Palavras/s |
|---|---|---|---|
${linhas.join('\n')}
`;

// __dirname (não import.meta.dirname): tsconfig deste projeto usa
// module: commonjs, e tsc reclama de import.meta fora de módulos ES.
writeFileSync(join(__dirname, '..', 'ROTEIRO-YT-LOVABLE.md'), md, 'utf8');
console.log('ROTEIRO-YT-LOVABLE.md gerado');
