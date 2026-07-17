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

// Pontos de interesse em coordenadas locais da janela, recalculados a
// partir do layout real de SaqueAutomaticoUI.tsx (sidebar 240px + content
// padding 28/36px + gap 22px entre header/banner/cards/footer — ver Task
// 12 recalibration report). A calibração anterior (toScreen(1213,278) pro
// toggle) mirava dentro do banner de imagem, não na linha do toggle —
// causa raiz do corte/desalinhamento reportado.
//
// Linha do toggle (Card A, "Saque por limite"): y 366–428 local, x
// 300–929 local → centro (614.65, 397).
// Bloco "Valor gatilho" (label+input+legenda): y 448–546 local, centro
// (614.65, 497).
// Card B "Conta de destino": x 975–1564 local (largura 589), y 302–874
// (caixa cheia) / conteúdo populado até ~628.
// Bloco "Chave PIX" (label+input+legenda): y 527–628 local, centro
// (1269.65, 577).
const TOGGLE = toScreen(891, 397); // centro do switch, na linha do toggle
const GATILHO_FIELD = toScreen(614.65, 496); // centro do input "R$"
const CHAVE_FIELD = toScreen(1269.65, 569); // centro do input "Chave PIX"
const SAVE_BUTTON = toScreen(1445, 934); // centro do botão "Salvar configuração"

// Rótulo "Saque por limite" + descrição — enquadramento enviesado pro
// texto (metade esquerda da linha), zoom de abertura da cena, pra dar
// tempo do espectador ler o que vai ser ativado antes de puxar a câmera
// pro toggle em si.
const FOCUS_LABEL = toScreen(480, 397);
// Linha inteira do toggle (rótulo + switch), centralizada — usada na fase
// de clique, enviesada um pouco mais pra direita que FOCUS_LABEL pra
// deixar o switch bem dentro do quadro.
const FOCUS_TOGGLE = toScreen(640, 397);
// Bloco "Valor gatilho" (label+input+legenda) — campo inteiro sem cortar
// texto digitado.
const FOCUS_GATILHO = toScreen(614.65, 497);
// Card "Conta de destino" inteiro — plano de estabelecimento no pan antes
// de entrar no campo Chave PIX.
const CARD_B_FOCUS = toScreen(1269.65, 470);
// Bloco "Chave PIX" (label+input+legenda) — close-up de digitação,
// simétrico ao FOCUS_GATILHO no Card A.
const FOCUS_CHAVE = toScreen(1269.65, 577);
// Enquadramento de zoom-out final: botão "Salvar" + contexto do
// formulário ao redor (não é o botão sozinho — é a cena inteira se
// recompondo antes da transição).
const BUTTON_FOCUS = toScreen(1150, 750);
const WINDOW_CENTER = {x: 540, y: 960};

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
  // Recalibrado (Task 12 — feedback de playback real: "cortando e não
  // centralizado, quero mais zoom"). Um único array de breakpoints
  // compartilhado por zoom e foco, um ponto por fase:
  //   0              → repouso (janela inteira)
  //   labelZoomPeak   → zoom forte (2.5x) no RÓTULO do toggle (dá tempo de ler)
  //   pullbackStart   → segura o pico até aqui
  //   toggleClick     → assenta em 2.25x na LINHA inteira do toggle (clique)
  //   toggleDone      → segura durante a animação do toggle/badge
  //   typeGatilho+20  → 2.3x no bloco "Valor gatilho" (digitação)
  //   panToDestStart  → começa a puxar a câmera pra 1.9x (plano de
  //                     estabelecimento do card "Conta de destino")
  //   cardBArrive     → chega no plano largo do card B (dá tempo do card
  //                     inteiro registrar antes de entrar no campo)
  //   chaveArrive     → empurra pra 2.3x, assentado no bloco "Chave PIX"
  //                     (a digitação typeChaveStart/End continua livre,
  //                     câmera só precisa estar assentada bem antes de
  //                     typeChaveEnd)
  //   zoomOutStart    → zoom out final 1.45x, reenquadra botão + formulário
  //   zoomOutStart+50 → segura até a transição
  //
  // panToDestStart(122) e chaveFocusStart(130) — que também disparam
  // focusField/typewriter — ficam só 8 frames de distância um do outro, o
  // que é rápido demais pra uma câmera pan+zoom perceptível. cardBArrive e
  // chaveArrive são marcos SÓ de câmera (não mexem em texto/typewriter),
  // dando à transição gatilho→cardB→chave um ritmo mais lento e legível.
  const cardBArrive = T.s03.panToDestStart + 18; // 140 abs 350
  const chaveArrive = T.s03.chaveFocusStart + 20; // 150 abs 360
  const breaks = [
    0,
    T.s03.labelZoomPeak,
    T.s03.pullbackStart,
    T.s03.toggleClick,
    T.s03.toggleDone,
    T.s03.typeGatilhoStart + 20,
    T.s03.panToDestStart,
    cardBArrive,
    chaveArrive,
    T.s03.zoomOutStart,
    T.s03.zoomOutStart + 50,
  ];
  const zoom = interpolate(
    frame,
    breaks,
    [1, 2.5, 2.5, 2.25, 2.25, 2.3, 2.3, 1.9, 2.3, 2.3, 1.45],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  const focusTargetX = interpolate(
    frame,
    breaks,
    [
      WINDOW_CENTER.x,
      FOCUS_LABEL.x,
      FOCUS_LABEL.x,
      FOCUS_TOGGLE.x,
      FOCUS_TOGGLE.x,
      FOCUS_GATILHO.x,
      FOCUS_GATILHO.x,
      CARD_B_FOCUS.x,
      FOCUS_CHAVE.x,
      FOCUS_CHAVE.x,
      BUTTON_FOCUS.x,
    ],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const focusTargetY = interpolate(
    frame,
    breaks,
    [
      WINDOW_CENTER.y,
      FOCUS_LABEL.y,
      FOCUS_LABEL.y,
      FOCUS_TOGGLE.y,
      FOCUS_TOGGLE.y,
      FOCUS_GATILHO.y,
      FOCUS_GATILHO.y,
      CARD_B_FOCUS.y,
      FOCUS_CHAVE.y,
      FOCUS_CHAVE.y,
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
