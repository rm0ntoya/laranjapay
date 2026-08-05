import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {KineticText, type KineticWord} from '../../components/KineticText';
import {Background} from '../../components/Background';
import {C, fontMono} from '../../lib/theme';
import {EASE_INOUT, enter} from '../../lib/anim';

type InterstitialProps = {
  eyebrow: string;
  words: KineticWord[];
  /** 1, 2 ou 3 — preenche a barra de progresso em terços. */
  etapa: number;
  marcos: {
    eyebrowStart: number;
    headingStart: number;
    progressStart: number;
    zoomThroughStart: number;
    dur: number;
  };
  /**
   * Tamanho do heading. Default 104 — reduzir quando o texto tiver mais
   * palavras (ex.: Y10 com 5), pra não estourar a lateral do quadro durante
   * a fase do zoom-through em que a opacidade ainda está alta.
   */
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
        <KineticText words={words} startFrame={marcos.headingStart} fontSize={fontSize} staggerFrames={4} />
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
