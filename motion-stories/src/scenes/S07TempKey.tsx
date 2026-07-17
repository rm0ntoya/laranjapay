import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Background} from '../components/Background';
import {Camera} from '../components/Camera';
import {Cursor} from '../components/Cursor';
import {TempKeyUI, type TempKeyUIState} from '../ui/TempKeyUI';
import {C} from '../lib/theme';
import {EASE_INOUT, EASE_OUT, SPRING_POP, SPRING_SOFT} from '../lib/anim';
import {T} from '../lib/timings';

const TEMP_KEY = 'a3f9c2e1-7b4d-4e88-9f21-c0d5a6b83e47';

// Canvas world coordinates (pré-zoom), calibrados via still-verification
// (frames 30/86/120/170/230 — ver report da Task 13). TempKeyUI já renderiza
// o canvas inteiro (1080x1920), então a "câmera" desta cena não escala uma
// janela de desktop — ela dá zoom dentro da própria página cheia.
const CENTER = {x: 540, y: 960};
const FOCUS_EMPTY = {x: 540, y: 480}; // título + card vazio + botão "Gerar"
const EMPTY_BUTTON = {x: 540, y: 634}; // botão "Gerar chave temporária"
const RING = {x: 908, y: 444}; // CountdownRing (dentro do card ativo)
const COPY_BUTTON = {x: 910, y: 606}; // botão "Copiar"

/**
 * Cena 7 — usuário gera uma chave Pix temporária: estado vazio -> clica
 * "Gerar" -> loading breve -> chave revela com stagger -> câmera zoom 1.8x
 * no CountdownRing (contagem estilizada) -> clica "Copiar" -> zoom-through
 * (câmera continua fechando, não abre) preparando o corte pra cena 8
 * (WhatsApp), conforme storyboard §Cena 7. Sem props: consome frame
 * relativo 0-239 (T.s07.dur) internamente.
 */
export const S07TempKey: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  // --- Entrada da página (0-45): sobe com spring + tilt 3D endireita,
  // mesmo movimento de entrada usado na S02. ---------------------------
  const enterProgress = spring({
    frame,
    fps,
    config: SPRING_SOFT,
    durationInFrames: T.s07.cursorToButtonStart,
  });
  const pageTranslateY = interpolate(enterProgress, [0, 1], [300, 0]);
  const tilt = interpolate(enterProgress, [0, 1], [4, 0]);
  const pageOpacity = interpolate(frame, [0, 20], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // --- Estado da UI -------------------------------------------------------
  const state: TempKeyUIState =
    frame < T.s07.clickFrame ? 'empty' : frame < T.s07.spinnerEnd ? 'loading' : 'active';

  const keyRevealProgress = interpolate(
    frame,
    [T.s07.keyAppearStart, T.s07.keyAppearStart + 24],
    [0, 1],
    {easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  // Contagem regressiva estilizada (não é 1:1 com tempo real): fica parada
  // em 1200 (20:00) até o zoom no anel começar, cai ~1 unidade a cada 15
  // frames durante a janela de zoom, e segura o último valor depois.
  const countdownElapsed = Math.max(
    0,
    Math.min(frame, T.s07.countdownTimelapseEnd) - T.s07.countdownZoomStart,
  );
  const secondsLeft = 1200 - Math.floor(countdownElapsed / 15);

  const copied = frame >= T.s07.copiedStart;
  const copiedProgress = spring({
    frame: frame - T.s07.copiedStart,
    fps,
    config: SPRING_POP,
  });

  // --- Câmera: zoom 1 -> 1.3 (entrada) -> segura -> 1.8 no CountdownRing
  // -> zoom-through (continua fechando) preparando o corte pra S08. -------
  const camBreaks = [
    0,
    T.s07.cursorToButtonStart, // 45
    T.s07.clickFrame, // 90
    T.s07.countdownZoomStart, // 135
    T.s07.countdownTimelapseEnd, // 210
    T.s07.transitionStart, // 230
    T.s07.dur, // 240
  ];

  const zoom = interpolate(
    frame,
    camBreaks,
    [1, 1.3, 1.3, 1.3, 1.8, 2.5, 3.3],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const focusX = interpolate(
    frame,
    camBreaks,
    [
      CENTER.x,
      FOCUS_EMPTY.x,
      FOCUS_EMPTY.x,
      FOCUS_EMPTY.x,
      RING.x,
      COPY_BUTTON.x,
      COPY_BUTTON.x,
    ],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const focusY = interpolate(
    frame,
    camBreaks,
    [
      CENTER.y,
      FOCUS_EMPTY.y,
      FOCUS_EMPTY.y,
      FOCUS_EMPTY.y,
      RING.y,
      COPY_BUTTON.y,
      COPY_BUTTON.y,
    ],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const camX = CENTER.x - focusX;
  const camY = CENTER.y - focusY;

  // --- Cursor ---------------------------------------------------------
  const cursorPath = [
    {x: CENTER.x, y: 900, frame: T.s07.cursorToButtonStart},
    {x: EMPTY_BUTTON.x, y: EMPTY_BUTTON.y, frame: T.s07.clickFrame},
    {x: EMPTY_BUTTON.x, y: EMPTY_BUTTON.y, frame: T.s07.keyAppearStart},
    {x: COPY_BUTTON.x, y: COPY_BUTTON.y, frame: T.s07.copyClick},
  ];
  const cursorOpacity = interpolate(
    frame,
    [
      T.s07.cursorToButtonStart - 5,
      T.s07.cursorToButtonStart,
      T.s07.transitionStart,
      T.s07.dur,
    ],
    [0, 1, 1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  // Fade laranja sutil no fim, preparando o corte pra S08 (zoom-through).
  const fadeOpacity = interpolate(frame, [T.s07.transitionStart, T.s07.dur], [0, 0.28], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill>
      <Background />
      <Camera zoom={zoom} x={camX} y={camY} tilt={tilt}>
        <div
          style={{
            opacity: pageOpacity,
            transform: `translateY(${pageTranslateY}px)`,
          }}
        >
          <TempKeyUI
            state={state}
            keyText={TEMP_KEY}
            keyRevealProgress={keyRevealProgress}
            secondsLeft={secondsLeft}
            copied={copied}
            copiedProgress={copiedProgress}
          />
        </div>
        <div style={{opacity: cursorOpacity}}>
          <Cursor path={cursorPath} clickFrames={[T.s07.clickFrame, T.s07.copyClick]} />
        </div>
      </Camera>
      <AbsoluteFill
        style={{
          background: `linear-gradient(135deg, rgba(255,255,255,0.85), ${C.brand})`,
          opacity: fadeOpacity,
          pointerEvents: 'none',
        }}
      />
    </AbsoluteFill>
  );
};
