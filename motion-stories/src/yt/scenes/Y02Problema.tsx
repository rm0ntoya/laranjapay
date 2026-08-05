import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {Background} from '../../components/Background';
import {Camera} from '../../components/Camera';
import {LovableAppUI} from '../ui/LovableAppUI';
import {EASE_INOUT, EASE_OUT, enter} from '../../lib/anim';
import {fontSans} from '../../lib/theme';
import {TY} from '../lib/timings-yt';

const CARD_W = 1360;
const CARD_H = 780;

// O contador de créditos vive na topbar do card (LovableAppUI: topbar de
// 68px, badge encostado na borda direita com 28px de padding). Medido a
// partir do JSX de LovableAppUI.tsx: badge ~131px de largura, centralizado
// verticalmente na topbar (y local 34) e com a borda direita 28px antes do
// fim do card (x local ~1266). Como o card fica centralizado no canvas
// 1920x1080, isso dá o ponto de interesse em coordenadas de TELA.
const CARD_LEFT = (1920 - CARD_W) / 2;
const CARD_TOP = (1080 - CARD_H) / 2;
const COUNTER = {x: CARD_LEFT + 1266, y: CARD_TOP + 34};
const SCREEN_CENTER = {x: 960, y: 540};

/**
 * Y02 — o problema. O contador cai 12 → 3 → 0 em degraus (não numa rampa
 * contínua: crédito é unidade discreta e o degrau lê melhor), o paywall
 * entra, a cena dessatura e a legenda fecha.
 */
export const Y02Problema: React.FC = () => {
  const frame = useCurrentFrame();

  const creditos = Math.round(
    interpolate(
      frame,
      [TY.y02.counter12, TY.y02.counter3 - 1, TY.y02.counter3, TY.y02.counter0 - 1, TY.y02.counter0],
      [12, 12, 3, 3, 0],
      {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
    ),
  );

  const entrada = enter(frame, 0, TY.y02.appEnterEnd);
  const desaturado = interpolate(frame, [TY.y02.desaturateStart, TY.y02.dur], [0, 0.85], {
    easing: EASE_OUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const overlay = enter(frame, TY.y02.overlayStart, 20);
  const zoom = interpolate(frame, [TY.y02.zoomStart, TY.y02.dur], [1, 1.28], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Translate que, após o scale(zoom) em torno do centro, deixa o contador
  // exatamente no centro da tela (mesma formação de S03SaqueConfig: o
  // translate roda ANTES do scale na composição do transform do <Camera>,
  // então o deslocamento necessário não depende do zoom atingido).
  const camX = interpolate(frame, [TY.y02.zoomStart, TY.y02.dur], [0, SCREEN_CENTER.x - COUNTER.x], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const camY = interpolate(frame, [TY.y02.zoomStart, TY.y02.dur], [0, SCREEN_CENTER.y - COUNTER.y], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill>
      <Background beams={1} />
      <Camera zoom={zoom} x={camX} y={camY}>
        <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
          <div
            className="rounded-2xl overflow-hidden border border-white/[0.08]"
            style={{
              width: CARD_W,
              height: CARD_H,
              position: 'relative',
              opacity: entrada,
              transform: `translateY(${(1 - entrada) * 40}px)`,
              boxShadow: '0 60px 160px -40px rgba(0,0,0,0.9)',
            }}
          >
            <LovableAppUI
              creditos={creditos}
              paywall={frame >= TY.y02.paywallStart}
              desaturado={desaturado}
              prompt="deixa o header sticky"
            />
          </div>
        </AbsoluteFill>
      </Camera>

      <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 70}}>
        <span
          style={{
            fontFamily: fontSans,
            fontSize: 46,
            fontWeight: 600,
            color: 'white',
            opacity: overlay,
            transform: `translateY(${(1 - overlay) * 14}px)`,
          }}
        >
          acabou de novo.
        </span>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
