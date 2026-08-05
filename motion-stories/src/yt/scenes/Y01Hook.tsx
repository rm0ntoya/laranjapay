import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Background} from '../../components/Background';
import {KineticText} from '../../components/KineticText';
import {C, fontMono} from '../../lib/theme';
import {SPRING_POP} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

/**
 * Y01 — hook de 5s. Três linhas kinetic em stagger, com a palavra-chave em
 * laranja, e o logo entrando por último no canto inferior.
 */
export const Y01Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const logo = spring({frame: frame - TY.y01.logoStart, fps, config: SPRING_POP});
  const logoOpacity = interpolate(logo, [0, 1], [0, 1]);

  // Deriva lenta de zoom: a cena nunca fica parada (regra de direção de arte).
  const zoom = interpolate(frame, [0, TY.y01.dur], [1.06, 1.0]);

  return (
    <AbsoluteFill>
      <Background />
      <AbsoluteFill
        style={{
          justifyContent: 'center',
          alignItems: 'center',
          transform: `scale(${zoom})`,
        }}
      >
        <div style={{display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center'}}>
          <KineticText
            words={[{text: 'CRÉDITOS'}, {text: 'INFINITOS', brand: true}]}
            startFrame={TY.y01.linha1Start}
            fontSize={128}
            staggerFrames={5}
          />
          {/* "LOVABLE" também vem em laranja: é o nome do produto de
              terceiro que ancora a promessa da linha — sem ele destacado,
              das três linhas só a 1 e a 3 têm palavra-chave, quebrando a
              regra "palavra-chave em laranja em cada linha". */}
          <KineticText
            words={[{text: 'NO'}, {text: 'LOVABLE', brand: true}]}
            startFrame={TY.y01.linha2Start}
            fontSize={128}
            staggerFrames={5}
          />
          <KineticText
            words={[{text: 'DE'}, {text: 'GRAÇA', brand: true}]}
            startFrame={TY.y01.linha3Start}
            fontSize={128}
            staggerFrames={5}
          />
        </div>
      </AbsoluteFill>

      <div
        style={{
          position: 'absolute',
          left: 80,
          bottom: 64,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          opacity: logoOpacity,
          transform: `translateY(${(1 - logo) * 16}px)`,
        }}
      >
        <span style={{width: 14, height: 14, borderRadius: 4, background: C.brand}} />
        <span
          style={{
            fontFamily: fontMono,
            fontSize: 20,
            letterSpacing: '0.24em',
            textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.75)',
          }}
        >
          LaranjaPay
        </span>
      </div>
    </AbsoluteFill>
  );
};
