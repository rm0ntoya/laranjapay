import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Background} from '../components/Background';
import {Camera} from '../components/Camera';
import {DesktopWindow} from '../components/DesktopWindow';
import {Cursor} from '../components/Cursor';
import {PainelSidebar} from '../ui/PainelSidebar';
import {DashboardUI} from '../ui/DashboardUI';
import {C} from '../lib/theme';
import {EASE_INOUT, SPRING_SOFT} from '../lib/anim';
import {T} from '../lib/timings';

const WINDOW_WIDTH = 1600;
const BASE_SCALE = 0.62;

// Centro aproximado do item "Saque Automático" na sidebar, em coordenadas de
// tela (pós BASE_SCALE, pré zoom de câmera). Calibrado via still-verification
// (frames 30/72/85/110 — ver report da Task 10).
const TARGET_X = 132;
const TARGET_Y = 758;

/**
 * Cena 2 — janela do painel entra de baixo, cursor desliza até "Saque
 * Automático" na sidebar, clica, e a câmera dá zoom-through no item pra
 * preparar o corte pra cena 3 (S03, já aberta na página de saque). Sem
 * props: consome frame relativo 0-119 (T.s02.dur) internamente.
 */
export const S02PainelZoom: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  // Fase 1 (0-40): janela entra de baixo com spring, tilt 3D endireita.
  const enterProgress = spring({
    frame,
    fps,
    config: SPRING_SOFT,
    durationInFrames: T.s02.windowEnterEnd,
  });
  const windowTranslateY = interpolate(enterProgress, [0, 1], [300, 0]);
  const tilt = interpolate(enterProgress, [0, 1], [4, 0]);

  // Fase 2 (35-65): cursor desliza até o item da sidebar; hover acende antes
  // da chegada (frame 58), fica aceso o suficiente pro espectador registrar
  // "o cursor está sobre este item" antes do click (que só vem em 82).
  const hoverSaque = frame >= T.s02.hoverSaqueStart;
  const cursorOpacity = interpolate(
    frame,
    [T.s02.cursorSlideStart - 5, T.s02.cursorSlideStart],
    [0, 1],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  // Fase 2+3 (35-120): a câmera acompanha o cursor desde que ele começa a se
  // mover (zoomStart == cursorSlideStart), não só depois do click — antes o
  // cursor "andava sozinho" e o zoom só reagia em 82, lendo como dois
  // movimentos desconectados. Curva: 1x (parado) -> ~1.9x enquanto o cursor
  // desliza e chega -> hold curto -> 2.6x no click -> 4.2x no zoom-through
  // final.
  const zoom = interpolate(
    frame,
    [T.s02.zoomStart, T.s02.cursorSlideEnd, T.s02.clickFrame, T.s02.zoomThroughStart, T.s02.dur],
    [1, 1.9, 2.6, 2.6, 4.2],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const panProgress = interpolate(
    frame,
    [T.s02.zoomStart, T.s02.cursorSlideEnd, T.s02.dur],
    [0, 0.55, 1],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  // O alvo (item de menu) desliza de sua posição natural até o centro da
  // tela; camX/camY são derivados pra manter esse ponto fixo sob o zoom da
  // Camera (que aplica scale(zoom) translate(x,y) a partir do centro).
  const focusX = interpolate(panProgress, [0, 1], [TARGET_X, 540]);
  const focusY = interpolate(panProgress, [0, 1], [TARGET_Y, 960]);
  const camX = (focusX - 540) / zoom - (TARGET_X - 540);
  const camY = (focusY - 960) / zoom - (TARGET_Y - 960);

  // Fade branco-alaranjado sutil no fim, preparando o corte pra S03.
  const fadeOpacity = interpolate(frame, [105, T.s02.dur], [0, 0.18], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill>
      <Background />
      <Camera zoom={zoom} x={camX} y={camY} tilt={tilt}>
        <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
          <div
            style={{
              transform: `scale(${BASE_SCALE}) translateY(${windowTranslateY}px)`,
              transformOrigin: 'center',
            }}
          >
            <DesktopWindow width={WINDOW_WIDTH}>
              <div style={{display: 'flex', width: WINDOW_WIDTH, height: 1000}}>
                <PainelSidebar active="dashboard" hoverSaque={hoverSaque} />
                <DashboardUI saldo={12847.32} />
              </div>
            </DesktopWindow>
          </div>
        </AbsoluteFill>
        <div style={{opacity: cursorOpacity}}>
          <Cursor
            path={[
              {x: 540, y: 1020, frame: T.s02.cursorSlideStart},
              {x: TARGET_X, y: TARGET_Y, frame: T.s02.cursorSlideEnd},
            ]}
            clickFrames={[T.s02.clickFrame]}
          />
        </div>
      </Camera>
      <AbsoluteFill
        style={{
          background: `linear-gradient(135deg, rgba(255,255,255,0.9), ${C.brand})`,
          opacity: fadeOpacity,
          pointerEvents: 'none',
        }}
      />
    </AbsoluteFill>
  );
};
