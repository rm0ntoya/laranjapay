import {interpolate, useCurrentFrame} from 'remotion';
import {C} from '../lib/theme';
import {EASE_INOUT} from '../lib/anim';

type Waypoint = {x: number; y: number; frame: number};

type CursorProps = {
  path: Waypoint[];
  clickFrames?: number[];
};

const CLICK_SCALE_DUR = 6;
const RIPPLE_DUR = 14;

/**
 * Cursor de mouse estilo macOS que percorre `path` (multi-stop interpolate
 * com EASE_INOUT) e "clica" nos frames de `clickFrames`: o ponteiro dá um
 * squeeze de escala e um anel laranja expande a partir do ponto de clique.
 */
export const Cursor: React.FC<CursorProps> = ({path, clickFrames = []}) => {
  const frame = useCurrentFrame();

  const inputRange = path.map((p) => p.frame);
  const xRange = path.map((p) => p.x);
  const yRange = path.map((p) => p.y);

  const easing = {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp' as const,
    extrapolateRight: 'clamp' as const,
  };

  const x =
    inputRange.length > 1
      ? interpolate(frame, inputRange, xRange, easing)
      : xRange[0] ?? 0;
  const y =
    inputRange.length > 1
      ? interpolate(frame, inputRange, yRange, easing)
      : yRange[0] ?? 0;

  // Escala de clique: para cada clickFrame ativo (frame dentro da janela de
  // 6 frames), computa um squeeze 1 -> 0.85 -> 1. Usa o maior squeeze ativo.
  let clickScale = 1;
  for (const cf of clickFrames) {
    const local = frame - cf;
    if (local >= 0 && local <= CLICK_SCALE_DUR) {
      const half = CLICK_SCALE_DUR / 2;
      const s =
        local <= half
          ? interpolate(local, [0, half], [1, 0.85], {
              easing: EASE_INOUT,
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            })
          : interpolate(local, [half, CLICK_SCALE_DUR], [0.85, 1], {
              easing: EASE_INOUT,
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
      clickScale = Math.min(clickScale, s);
    }
  }

  return (
    <>
      {/* Ripples de clique — um por clickFrame ativo, independentes entre si */}
      {clickFrames.map((cf) => {
        const local = frame - cf;
        if (local < 0 || local > RIPPLE_DUR) return null;

        const progress = local / RIPPLE_DUR;
        const scale = interpolate(progress, [0, 1], [0.3, 2.2]);
        const opacity = interpolate(progress, [0, 1], [0.8, 0]);

        // Posição do clique é a posição do cursor no momento cf, não a atual.
        const cx =
          inputRange.length > 1
            ? interpolate(cf, inputRange, xRange, easing)
            : xRange[0] ?? 0;
        const cy =
          inputRange.length > 1
            ? interpolate(cf, inputRange, yRange, easing)
            : yRange[0] ?? 0;

        return (
          <div
            key={cf}
            style={{
              position: 'absolute',
              left: cx,
              top: cy,
              width: 40,
              height: 40,
              marginLeft: -20,
              marginTop: -20,
              borderRadius: '50%',
              border: `2px solid ${C.brand}`,
              opacity,
              transform: `scale(${scale})`,
              pointerEvents: 'none',
            }}
          />
        );
      })}

      {/* Ponteiro macOS */}
      <div
        style={{
          position: 'absolute',
          left: x,
          top: y,
          transform: `scale(${clickScale})`,
          transformOrigin: 'top left',
          pointerEvents: 'none',
          filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.5))',
        }}
      >
        <svg width={30} height={30} viewBox="0 0 30 30" fill="none">
          <path
            d="M6 2L6 24L11.5 19L15 27L19 25L15.5 17L23 17L6 2Z"
            fill="white"
            stroke="#0a0705"
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </>
  );
};
