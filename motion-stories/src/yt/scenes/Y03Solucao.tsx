import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Background} from '../../components/Background';
import {LovableAppUI} from '../ui/LovableAppUI';
import {ExtensionPopupUI} from '../ui/ExtensionPopupUI';
import {C, fontMono} from '../../lib/theme';
import {EASE_OUT, SPRING_POP, enter} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

/**
 * Y03 — a virada. Flash laranja devolve a cor, split screen mostra causa
 * (extensão conectada) e efeito (créditos infinitos), e o selo do preço
 * crava por cima. É onde o claim "100% grátis" aparece pela primeira vez.
 */
export const Y03Solucao: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const flash = interpolate(frame, [TY.y03.flashStart, TY.y03.flashStart + 10], [0.85, 0], {
    easing: EASE_OUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const split = enter(frame, TY.y03.splitStart, 26);
  const connected = frame >= TY.y03.popupConnected;
  const infinito = frame >= TY.y03.infinityStart;
  const bloom = enter(frame, TY.y03.infinityStart, 24);
  const selo = spring({frame: frame - TY.y03.seloStart, fps, config: SPRING_POP});

  return (
    <AbsoluteFill>
      <Background />
      <AbsoluteFill
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 48,
          padding: 80,
        }}
      >
        <div
          style={{
            opacity: split,
            transform: `translateX(${(1 - split) * -60}px)`,
          }}
        >
          <ExtensionPopupUI
            email="cliente@exemplo.com"
            senhaMascarada="••••••••"
            focusField="none"
            connected={connected}
            progress={split}
          />
        </div>

        <div
          className="rounded-2xl overflow-hidden border border-white/[0.08]"
          style={{
            width: 900,
            height: 560,
            position: 'relative',
            opacity: split,
            transform: `translateX(${(1 - split) * 60}px)`,
            boxShadow: '0 60px 160px -40px rgba(255,106,0,0.3)',
          }}
        >
          <LovableAppUI
            creditos={infinito ? 'infinito' : 0}
            bloom={bloom}
            prompt="cria uma landing nova"
            resposta={infinito}
          />
        </div>
      </AbsoluteFill>

      {/* Selo de preço */}
      <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
        <div
          style={{
            padding: '18px 34px',
            borderRadius: 999,
            background: C.brand,
            color: '#050505',
            fontFamily: fontMono,
            fontSize: 34,
            fontWeight: 700,
            letterSpacing: '0.08em',
            transform: `scale(${interpolate(selo, [0, 1], [0.4, 1])}) rotate(${interpolate(selo, [0, 1], [-8, -3])}deg)`,
            opacity: selo,
            boxShadow: '0 0 80px rgba(255,106,0,0.6)',
          }}
        >
          R$ 0,00 · 100% GRÁTIS
        </div>
      </AbsoluteFill>

      {/* Flash de virada */}
      <AbsoluteFill style={{background: C.brand, opacity: flash, pointerEvents: 'none'}} />
    </AbsoluteFill>
  );
};
