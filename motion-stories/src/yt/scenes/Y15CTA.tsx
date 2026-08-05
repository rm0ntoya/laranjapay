import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {ArrowDown} from 'lucide-react';
import {Background} from '../../components/Background';
import {C, fontMono, fontSans} from '../../lib/theme';
import {SPRING_POP, enter} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

/**
 * Y15 — último frame do vídeo. laranja.site em mono grande, seta pulsando
 * pra descrição e fade to black nos últimos 15 frames (tem que fechar em
 * preto de verdade, não cinza — é a última coisa que o espectador vê).
 */
export const Y15CTA: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const logo = spring({frame: frame - TY.y15.logoStart, fps, config: SPRING_POP});
  const url = enter(frame, TY.y15.urlStart, 24);
  const seta = enter(frame, TY.y15.setaStart, 18);
  const sub = enter(frame, TY.y15.subStart, 20);

  // Pulso da seta depois que ela entra — amplitude pequena (±8%) pra não
  // ficar epilético, frequência lenta (~26 frames por ciclo em 30fps).
  const setaPulse =
    frame >= TY.y15.setaStart ? 1 + Math.sin((frame - TY.y15.setaStart) / 7) * 0.08 : 1;

  const fade = interpolate(frame, [TY.y15.fadeToBlackStart, TY.y15.dur - 1], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill>
      <Background />
      <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', gap: 26}}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            transform: `scale(${interpolate(logo, [0, 1], [0.7, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            })})`,
            opacity: logo,
          }}
        >
          <span style={{width: 26, height: 26, borderRadius: 8, background: C.brand}} />
          <span
            style={{
              fontFamily: fontMono,
              fontSize: 34,
              letterSpacing: '0.24em',
              textTransform: 'uppercase',
              color: 'white',
            }}
          >
            LaranjaPay
          </span>
        </div>

        <span
          style={{
            fontFamily: fontMono,
            fontSize: 96,
            fontWeight: 700,
            letterSpacing: '-0.02em',
            color: C.brand,
            opacity: url,
            transform: `translateY(${(1 - url) * 18}px)`,
            textShadow: '0 0 80px rgba(255,106,0,0.5)',
          }}
        >
          laranja.site
        </span>

        <span
          style={{
            fontFamily: fontSans,
            fontSize: 26,
            color: 'rgba(255,255,255,0.6)',
            opacity: sub,
          }}
        >
          crie sua conta grátis
        </span>

        <div
          style={{
            marginTop: 22,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 10,
            opacity: seta,
            transform: `scale(${setaPulse})`,
          }}
        >
          <ArrowDown size={44} style={{color: C.accent}} />
          <span
            style={{
              fontFamily: fontMono,
              fontSize: 22,
              letterSpacing: '0.3em',
              textTransform: 'uppercase',
              color: 'white',
            }}
          >
            Link na descrição
          </span>
        </div>
      </AbsoluteFill>

      <AbsoluteFill style={{background: '#000', opacity: fade, pointerEvents: 'none'}} />
    </AbsoluteFill>
  );
};
