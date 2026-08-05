import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {Background} from '../../components/Background';
import {Camera} from '../../components/Camera';
import {Cursor} from '../../components/Cursor';
import {Caret} from '../../components/Caret';
import {Toast} from '../../components/Toast';
import {BrowserChrome} from '../ui/BrowserChrome';
import {LovablePageUI} from '../ui/LovablePageUI';
import {
  ContasCardUI,
  POI_BOTAO_CRIAR,
  POI_EMAIL,
  POI_NOME,
  POI_OPCAO_VITALICIO,
  POI_VALIDADE,
} from '../ui/ContasCardUI';
import {KeyboardUI} from '../ui/KeyboardUI';
import {camTo, toScreen, WINDOW_LEFT, WINDOW_TOP} from '../lib/layout';
import {EASE_INOUT, enter, typewriter} from '../../lib/anim';
import {TY} from '../lib/timings-yt';
import {Y05_ENQUADRAMENTO_FINAL} from './Y05AbrirPainel';

const EMAIL = 'cliente@exemplo.com';
const NOME = 'João Silva';

// POIs em coordenadas de tela (os exportados pelo card são locais).
const S_EMAIL = toScreen(POI_EMAIL.x, POI_EMAIL.y);
const S_NOME = toScreen(POI_NOME.x, POI_NOME.y);
const S_VALIDADE = toScreen(POI_VALIDADE.x, POI_VALIDADE.y);
const S_OPCAO = toScreen(POI_OPCAO_VITALICIO.x, POI_OPCAO_VITALICIO.y);
const S_BOTAO = toScreen(POI_BOTAO_CRIAR.x, POI_BOTAO_CRIAR.y);

/**
 * Y06 — o passo-a-passo de criar a conta. A câmera acompanha o cursor de
 * campo em campo; o teclado sobe durante a digitação e desce antes do
 * clique final, pra não competir com o botão.
 */
export const Y06CriarConta: React.FC = () => {
  const frame = useCurrentFrame();

  // --- Campos ---------------------------------------------------------
  const email = typewriter(EMAIL, frame, TY.y06.typeEmailStart, 5);
  const nome = typewriter(NOME, frame, TY.y06.typeNomeStart, 4);

  const focusField: 'none' | 'email' | 'nome' =
    frame >= TY.y06.tabToNome && frame < TY.y06.cursorSelectEnd
      ? 'nome'
      : frame >= TY.y06.emailClick && frame < TY.y06.tabToNome
        ? 'email'
        : 'none';

  // Tecla acesa = ÚLTIMO caractere já digitado. Usar o "próximo" deixaria
  // teclado e campo fora de fase em um frame, o que aparece no vídeo.
  const digitandoEmail = frame >= TY.y06.typeEmailStart && frame <= TY.y06.typeEmailEnd;
  const digitandoNome = frame >= TY.y06.typeNomeStart && frame <= TY.y06.typeNomeEnd;
  const activeChar = digitandoEmail
    ? (email.slice(-1) || null)
    : digitandoNome
      ? (nome.slice(-1) || null)
      : null;

  // Teclado: sobe pro início da digitação. Desce logo que o nome termina de
  // ser digitado — não há mais nenhum campo de texto depois disso, e
  // segurá-lo até `optionClick` (como o plano original previa) cobria o
  // dropdown de Validade: still de verificação no frame 1160 mostrou 5 das
  // 6 opções escondidas atrás do teclado (mesma cor de fundo do teclado,
  // rgba(10,7,5,0.92), amostrada nos pixels onde as opções deveriam estar).
  // Desce a tempo de sumir ~4 frames antes do cursor chegar no select.
  const kbIn = enter(frame, TY.y06.cursorEmailEnd, TY.y06.keyboardEnterEnd - TY.y06.cursorEmailEnd);
  const kbOut = enter(frame, TY.y06.typeNomeEnd, TY.y06.cursorSelectEnd - TY.y06.typeNomeEnd - 4);
  const keyboardProgress = kbIn * (1 - kbOut);

  // --- Select ---------------------------------------------------------
  const selectOpen = frame >= TY.y06.selectClick && frame < TY.y06.optionClick;
  const hoveredOption = frame >= TY.y06.optionHover ? 'Vitalício' : null;
  const validade = frame >= TY.y06.optionClick ? 'Vitalício' : '30 dias';

  // --- Botão / submit -------------------------------------------------
  // Mesma condição do produto (podeCriar): e-mail preenchido. O marco
  // `buttonEnabled` coincide com `optionClick` de propósito — narrativamente
  // o botão só "acorda" depois que os dois campos visíveis (e-mail e
  // validade) já foram preenchidos pelo espectador, ainda que o gate real
  // do produto dependa só do e-mail.
  const botaoDisabled = !(frame >= TY.y06.buttonEnabled && email.length === EMAIL.length);
  const botaoPressed = frame >= TY.y06.criarClick && frame < TY.y06.criarClick + 6;
  const spinner = frame >= TY.y06.criarClick && frame < TY.y06.spinnerEnd;

  // --- Toast ----------------------------------------------------------
  const toastProgress = interpolate(
    frame,
    [TY.y06.toastStart, TY.y06.toastStart + 14, TY.y06.toastEnd - 14, TY.y06.toastEnd],
    [0, 1, 1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  // --- Câmera ---------------------------------------------------------
  // O frame 0 usa o CONTRATO de corte invisível com a Y05: zoom e POI
  // importados de `Y05_ENQUADRAMENTO_FINAL`, não re-derivados. Do
  // `zoomCardEnd` em diante a câmera assume os próprios POIs desta cena.
  const breaks = [
    0,
    TY.y06.zoomCardEnd,
    TY.y06.typeEmailEnd,
    TY.y06.typeNomeStart,
    TY.y06.typeNomeEnd,
    TY.y06.selectClick,
    TY.y06.optionClick,
    TY.y06.criarClick,
    TY.y06.dur,
  ];
  const zoom = interpolate(
    frame,
    breaks,
    [Y05_ENQUADRAMENTO_FINAL.zoom, 1.9, 1.9, 1.9, 1.9, 2.0, 2.0, 1.75, 1.7],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const foco = [
    Y05_ENQUADRAMENTO_FINAL.poi,
    S_EMAIL,
    S_EMAIL,
    S_NOME,
    S_NOME,
    S_VALIDADE,
    S_VALIDADE,
    S_BOTAO,
    S_BOTAO,
  ];
  const focusX = interpolate(frame, breaks, foco.map((p) => p.x), {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const focusY = interpolate(frame, breaks, foco.map((p) => p.y), {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const cam = camTo({x: focusX, y: focusY});

  // --- Cursor ---------------------------------------------------------
  // Cada alvo é alcançado e SEGURADO; o click vem >=15 frames depois.
  const cursorPath = [
    {x: S_EMAIL.x - 240, y: S_EMAIL.y + 180, frame: 0},
    {x: S_EMAIL.x, y: S_EMAIL.y, frame: TY.y06.cursorEmailEnd},
    {x: S_EMAIL.x, y: S_EMAIL.y, frame: TY.y06.typeEmailEnd},
    {x: S_NOME.x, y: S_NOME.y, frame: TY.y06.tabToNome},
    {x: S_NOME.x, y: S_NOME.y, frame: TY.y06.typeNomeEnd},
    {x: S_VALIDADE.x, y: S_VALIDADE.y, frame: TY.y06.cursorSelectEnd},
    {x: S_VALIDADE.x, y: S_VALIDADE.y, frame: TY.y06.dropdownOpenEnd},
    {x: S_OPCAO.x, y: S_OPCAO.y, frame: TY.y06.optionHover},
    {x: S_OPCAO.x, y: S_OPCAO.y, frame: TY.y06.optionClick},
    {x: S_BOTAO.x, y: S_BOTAO.y, frame: TY.y06.cursorButtonEnd},
    {x: S_BOTAO.x, y: S_BOTAO.y, frame: TY.y06.dur},
  ];

  return (
    <AbsoluteFill>
      <Background />
      <Camera zoom={zoom} x={cam.x} y={cam.y}>
        <AbsoluteFill>
          <div style={{position: 'absolute', left: WINDOW_LEFT, top: WINDOW_TOP}}>
            <BrowserChrome url="laranja.site/app/lovable">
              <LovablePageUI>
                <ContasCardUI
                  email={email}
                  nome={nome}
                  validade={validade}
                  focusField={focusField}
                  caret={<Caret visible={focusField !== 'none'} />}
                  selectOpen={selectOpen}
                  hoveredOption={hoveredOption}
                  botaoDisabled={botaoDisabled}
                  botaoPressed={botaoPressed}
                  spinner={spinner}
                  contas={[]}
                />
              </LovablePageUI>
            </BrowserChrome>
          </div>
        </AbsoluteFill>
        <Cursor
          path={cursorPath}
          clickFrames={[TY.y06.emailClick, TY.y06.selectClick, TY.y06.optionClick, TY.y06.criarClick]}
        />
      </Camera>

      {/* Teclado e toast ficam FORA da câmera: são overlays de tela, não
          elementos da página, e não devem sofrer o zoom. */}
      <KeyboardUI activeChar={activeChar} progress={keyboardProgress} />
      <div style={{position: 'absolute', right: 56, top: 56}}>
        <Toast title="Conta criada" value="cliente@exemplo.com" icon="zap" progress={toastProgress} />
      </div>
    </AbsoluteFill>
  );
};
