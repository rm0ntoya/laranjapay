import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {KineticText, type KineticWord} from '../../components/KineticText';
import {Background} from '../../components/Background';
import {C, fontMono} from '../../lib/theme';
import {EASE_INOUT, enter} from '../../lib/anim';

const STAGGER_FRAMES = 4;

type InterstitialProps = {
  eyebrow: string;
  /**
   * Palavras do heading. Uma lista simples (`KineticWord[]`) vira uma linha
   * só — caso da Y04/Y08. Uma lista de linhas (`KineticWord[][]`) empilha
   * várias `KineticText`, uma por linha — caso da Y10 (5 palavras não cabem
   * numa linha só a 104px sem estourar a lateral durante o zoom-through).
   * A cascata de entrada continua contígua entre as linhas: cada linha só
   * começa depois que a anterior já disparou todas as suas palavras, então
   * o efeito lê como uma única sequência kinetic, não duas animações soltas.
   */
  words: KineticWord[] | KineticWord[][];
  /** 1, 2 ou 3 — preenche a barra de progresso em terços. */
  etapa: number;
  marcos: {
    eyebrowStart: number;
    headingStart: number;
    progressStart: number;
    zoomThroughStart: number;
    dur: number;
  };
  /** Tamanho do heading. Default 104 — igual nas três cenas. */
  fontSize?: number;
};

/**
 * Interstitial de passo. Sai com zoom-through (a tela é atravessada, não
 * cortada) — por isso a cena seguinte entra em corte seco.
 */
export const Interstitial: React.FC<InterstitialProps> = ({
  eyebrow,
  words,
  etapa,
  marcos,
  fontSize = 104,
}) => {
  const frame = useCurrentFrame();

  const eyebrowP = enter(frame, marcos.eyebrowStart, 16);
  const progressP = enter(frame, marcos.progressStart, 24);

  // Zoom-through: escala explode no fim da cena e a opacidade cai.
  const zoom = interpolate(frame, [marcos.zoomThroughStart, marcos.dur], [1, 2.4], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  // Mesmo easing do zoom — sem isso a queda de opacidade era linear ao lado
  // de uma escala em EASE_INOUT, o que lia como "linear visível".
  const fade = interpolate(frame, [marcos.zoomThroughStart + 8, marcos.dur], [1, 0], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Normaliza `words` pra sempre trabalhar com uma lista de linhas — uma
  // única linha vira uma lista de 1. `startFrame` de cada linha soma o
  // total de palavras já disparadas nas linhas anteriores, então a cascata
  // segue contínua através da quebra (mesma lógica de Y01Hook.tsx, só que
  // calculada em vez de marcada manualmente por linha).
  const lines: KineticWord[][] = Array.isArray(words[0])
    ? (words as KineticWord[][])
    : [words as KineticWord[]];

  let wordsSoFar = 0;
  const lineStarts = lines.map((line) => {
    const start = marcos.headingStart + wordsSoFar * STAGGER_FRAMES;
    wordsSoFar += line.length;
    return start;
  });

  return (
    <AbsoluteFill>
      <Background beams={1} />
      <AbsoluteFill
        style={{
          justifyContent: 'center',
          alignItems: 'center',
          gap: 26,
          transform: `scale(${zoom})`,
          opacity: fade,
        }}
      >
        <span
          style={{
            fontFamily: fontMono,
            fontSize: 22,
            letterSpacing: '0.4em',
            textTransform: 'uppercase',
            color: C.accent,
            opacity: eyebrowP,
            transform: `translateY(${(1 - eyebrowP) * 12}px)`,
          }}
        >
          {eyebrow}
        </span>
        <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8}}>
          {lines.map((line, i) => (
            <KineticText
              key={i}
              words={line}
              startFrame={lineStarts[i]}
              fontSize={fontSize}
              staggerFrames={STAGGER_FRAMES}
            />
          ))}
        </div>
        <div style={{width: 420, height: 4, borderRadius: 999, background: 'rgba(255,255,255,0.1)'}}>
          <div
            style={{
              width: `${(etapa / 3) * 100 * progressP}%`,
              height: '100%',
              borderRadius: 999,
              background: C.brand,
              boxShadow: `0 0 20px ${C.brand}`,
            }}
          />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
