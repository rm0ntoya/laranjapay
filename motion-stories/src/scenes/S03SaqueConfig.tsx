import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Background} from '../components/Background';
import {Camera} from '../components/Camera';
import {DesktopWindow} from '../components/DesktopWindow';
import {Cursor} from '../components/Cursor';
import {PainelSidebar} from '../ui/PainelSidebar';
import {SaqueAutomaticoUI} from '../ui/SaqueAutomaticoUI';
import {EASE_INOUT, SPRING_POP, typewriter} from '../lib/anim';
import {T} from '../lib/timings';

const WINDOW_WIDTH = 1600;
const BASE_SCALE = 0.62;

// Janela fica centralizada na tela (mesma convenção da S02). Um ponto em
// coordenadas locais da janela (pré-scale, incluindo os 44px da barra de
// título) mapeia pra tela via WINDOW_LEFT + local*BASE_SCALE /
// WINDOW_TOP + local*BASE_SCALE.
const WINDOW_LEFT = 44;
const WINDOW_TOP = 636.5;
const toScreen = (localX: number, localY: number) => ({
  x: WINDOW_LEFT + localX * BASE_SCALE,
  y: WINDOW_TOP + localY * BASE_SCALE,
});

// Pontos de interesse em coordenadas locais da janela (calibrados via
// still-verification — ver report da Task 11).
const TOGGLE = toScreen(907, 449);
const GATILHO_FIELD = toScreen(614, 539);
const CHAVE_FIELD = toScreen(1270, 662);
const SAVE_BUTTON = toScreen(1445, 978);
// Card A tem dois enquadramentos sequenciais: primeiro toggle + badge
// "Ativo" no header (fase de clique), depois um close-up no campo Valor
// gatilho (fase de digitação) — juntar os dois num único foco cortava o
// texto digitado pela borda da tela.
const FOCUS_TOGGLE = toScreen(1213, 278);
const FOCUS_GATILHO = toScreen(620, 539);
const CARD_B_FOCUS = toScreen(1270, 644); // "Conta de destino"
const BUTTON_FOCUS = toScreen(1445, 978);
const WINDOW_CENTER = {x: 540, y: 960};
// Rótulo "Saque por limite" + descrição, à esquerda da mesma linha do
// toggle (row com justify-content:space-between — texto alinhado à
// esquerda do card, toggle alinhado à direita, mesmo eixo Y). Alvo do
// zoom de abertura da cena, pra dar tempo do espectador ler o que está
// sendo ativado antes da câmera panar pro toggle em si.
const FOCUS_LABEL = toScreen(660, 449);

/**
 * Cena 3 — usuário configura o saque automático: liga o toggle, digita o
 * valor gatilho, digita a chave PIX de destino e salva. Sem props: consome
 * frame relativo 0-269 (T.s03.dur) internamente.
 */
export const S03SaqueConfig: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  // --- Estado do toggle ---------------------------------------------
  const toggleOn = frame >= T.s03.toggleClick;
  const toggleProgress = spring({
    frame: frame - T.s03.toggleClick,
    fps,
    config: SPRING_POP,
  });

  // --- Campos de texto -------------------------------------------------
  const focusField: 'none' | 'gatilho' | 'chave' =
    frame >= T.s03.chaveFocusStart
      ? 'chave'
      : frame >= T.s03.gatilhoFocusStart
        ? 'gatilho'
        : 'none';

  const gatilhoText = typewriter('500,00', frame, T.s03.typeGatilhoStart, 3);
  const chaveText = typewriter('ruan@laranja.site', frame, T.s03.typeChaveStart, 2);

  // --- Salvar ------------------------------------------------------------
  const saved = frame >= T.s03.savedStart;
  const savedProgress = spring({
    frame: frame - T.s03.savedStart,
    fps,
    config: SPRING_POP,
  });

  // --- Câmera: um progress por fase de movimento, zoom e foco derivados dele ---
  // Fase 1 (0-15): zoom sobe rápido e forte (1 -> 2.2x) mirando o RÓTULO do
  // toggle, não o toggle em si — dá tempo do espectador ler o que vai ser
  // ativado. Fase 2 (15-48): segura o zoom grande até 25, depois PUXA A
  // CÂMERA PRA TRÁS (2.2 -> 1.6x) enquanto pana pro toggle, clicando já
  // assentado em 1.6x (não mais um corte abrupto de 1.6x direto pro click).
  // Fase 3 em diante: mesmo comportamento de antes (1.6x sustentado durante
  // a digitação, zoom out 1.2x no final).
  const zoomBreaks = [
    0,
    T.s03.labelZoomPeak,
    T.s03.pullbackStart,
    T.s03.toggleClick,
    T.s03.zoomOutStart,
    T.s03.zoomOutStart + 50,
  ];
  const zoom = interpolate(frame, zoomBreaks, [1, 2.2, 2.2, 1.6, 1.6, 1.2], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const focusBreaks = [
    0,
    T.s03.labelZoomPeak,
    T.s03.pullbackStart,
    T.s03.toggleClick,
    T.s03.toggleDone,
    T.s03.typeGatilhoStart + 20,
    T.s03.panToDestStart,
    T.s03.zoomOutStart,
    T.s03.zoomOutStart + 50,
  ];
  const focusTargetX = interpolate(
    frame,
    focusBreaks,
    [
      WINDOW_CENTER.x,
      FOCUS_LABEL.x,
      FOCUS_LABEL.x,
      FOCUS_TOGGLE.x,
      FOCUS_TOGGLE.x,
      FOCUS_GATILHO.x,
      FOCUS_GATILHO.x,
      CARD_B_FOCUS.x,
      BUTTON_FOCUS.x,
    ],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const focusTargetY = interpolate(
    frame,
    focusBreaks,
    [
      WINDOW_CENTER.y,
      FOCUS_LABEL.y,
      FOCUS_LABEL.y,
      FOCUS_TOGGLE.y,
      FOCUS_TOGGLE.y,
      FOCUS_GATILHO.y,
      FOCUS_GATILHO.y,
      CARD_B_FOCUS.y,
      BUTTON_FOCUS.y,
    ],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  // Translate que, após o scale(zoom) em torno do centro, deixa o ponto de
  // interesse exatamente no centro da tela (formação independente de zoom).
  const camX = WINDOW_CENTER.x - focusTargetX;
  const camY = WINDOW_CENTER.y - focusTargetY;

  // --- Cursor -----------------------------------------------------------
  const cursorPath = [
    {x: WINDOW_CENTER.x, y: WINDOW_CENTER.y + 200, frame: 0},
    {x: TOGGLE.x, y: TOGGLE.y, frame: T.s03.toggleClick - 6},
    {x: GATILHO_FIELD.x, y: GATILHO_FIELD.y, frame: T.s03.gatilhoFocusStart},
    {x: GATILHO_FIELD.x, y: GATILHO_FIELD.y, frame: T.s03.typeGatilhoEnd},
    {x: CHAVE_FIELD.x, y: CHAVE_FIELD.y, frame: T.s03.chaveFocusStart},
    {x: CHAVE_FIELD.x, y: CHAVE_FIELD.y, frame: T.s03.typeChaveEnd},
    {x: SAVE_BUTTON.x, y: SAVE_BUTTON.y, frame: T.s03.saveClick - 8},
    {x: SAVE_BUTTON.x, y: SAVE_BUTTON.y, frame: T.s03.dur},
  ];

  const cursorOpacity = interpolate(frame, [0, 10], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill>
      <Background />
      <Camera zoom={zoom} x={camX} y={camY}>
        <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
          <div style={{transform: `scale(${BASE_SCALE})`, transformOrigin: 'center'}}>
            <DesktopWindow width={WINDOW_WIDTH}>
              <div style={{display: 'flex', width: WINDOW_WIDTH, height: 1000}}>
                <PainelSidebar active="saque" />
                <SaqueAutomaticoUI
                  toggleOn={toggleOn}
                  toggleProgress={toggleProgress}
                  gatilhoText={gatilhoText}
                  chaveText={chaveText}
                  focusField={focusField}
                  saved={saved}
                  savedProgress={savedProgress}
                />
              </div>
            </DesktopWindow>
          </div>
        </AbsoluteFill>
        <div style={{opacity: cursorOpacity}}>
          <Cursor path={cursorPath} clickFrames={[T.s03.toggleClick, T.s03.saveClick]} />
        </div>
      </Camera>
    </AbsoluteFill>
  );
};
