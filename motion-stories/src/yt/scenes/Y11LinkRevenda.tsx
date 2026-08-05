import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {Background} from '../../components/Background';
import {Camera} from '../../components/Camera';
import {Cursor} from '../../components/Cursor';
import {Caret} from '../../components/Caret';
import {Toast} from '../../components/Toast';
import {BrowserChrome} from '../ui/BrowserChrome';
import {LovablePageUI} from '../ui/LovablePageUI';
import {ContasCardUI} from '../ui/ContasCardUI';
import {
  LinksCardUI,
  POI_GERAR,
  POI_LINK_URL,
  POI_VALIDADE_LINK,
  POI_VALOR,
} from '../ui/LinksCardUI';
import {calcTaxa} from '../lib/fee';
import {camTo, toScreen, WINDOW_LEFT, WINDOW_TOP} from '../lib/layout';
import {EASE_INOUT, EASE_OUT, enter, typewriter} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

const VALOR_TEXTO = '97,00';
const VALOR_CENTS = 9700;
const {recebeCents} = calcTaxa(VALOR_CENTS); // 7760 — travado por teste na Task 4

// A página rola pra trazer o card de links pra dentro do viewport. Todo POI
// do card é local à página, então subtrai-se o scroll ao converter.
const SCROLL_FINAL = 620;
const poiComScroll = (poi: {x: number; y: number}) => toScreen(poi.x, poi.y - SCROLL_FINAL);

const S_VALOR = poiComScroll(POI_VALOR);
const S_VALIDADE = poiComScroll(POI_VALIDADE_LINK);
const S_GERAR = poiComScroll(POI_GERAR);
const S_URL = poiComScroll(POI_LINK_URL);

const CONTA_EXISTENTE = {
  email: 'cliente@exemplo.com',
  validade: 'Vitalício',
  origem: 'Manual' as const,
  device: 'Dispositivo vinculado' as const,
};

/**
 * Y11 — cria o link de revenda. A linha de cálculo conta com números
 * tabulares e mostra a taxa de 20% explicitamente: o vídeo afirma "grátis"
 * pra criar/usar, então a taxa da revenda tem que estar visível aqui.
 */
export const Y11LinkRevenda: React.FC = () => {
  const frame = useCurrentFrame();

  const scrollY = interpolate(frame, [0, TY.y11.scrollEnd], [0, SCROLL_FINAL], {
    easing: EASE_OUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const valor = typewriter(VALOR_TEXTO, frame, TY.y11.typeValorStart, 6);
  const focusField: 'none' | 'valor' =
    frame >= TY.y11.valorClick && frame < TY.y11.cursorValidadeEnd ? 'valor' : 'none';

  // Contagem dos números da linha de cálculo. Só aparece quando o valor
  // digitado já é >= R$ 5,00 (mínimo do produto).
  const rollP = enter(frame, TY.y11.calcStart, TY.y11.calcRollEnd - TY.y11.calcStart);
  const calc =
    frame >= TY.y11.calcStart
      ? {paga: (VALOR_CENTS / 100) * rollP, recebe: (recebeCents / 100) * rollP}
      : null;

  const selectOpen = frame >= TY.y11.validadeClick && frame < TY.y11.validadeChosen;
  const hoveredOption = frame >= TY.y11.validadeClick + 16 ? '30 dias' : null;
  const validade = frame >= TY.y11.validadeChosen ? '30 dias' : 'Vitalício';

  const botaoDisabled = !(valor.length === VALOR_TEXTO.length && frame >= TY.y11.validadeChosen);
  const botaoPressed = frame >= TY.y11.gerarClick && frame < TY.y11.gerarClick + 6;
  const spinner = frame >= TY.y11.gerarClick && frame < TY.y11.spinnerEnd;

  const linhaProgress = enter(frame, TY.y11.linhaListaStart, 22);
  const links =
    frame >= TY.y11.linhaListaStart
      ? [
          {
            titulo: 'Créditos Infinitos Lovable',
            url: 'laranja.site/pay/creditos-lovable',
            valorCents: VALOR_CENTS,
            validade: '30 dias',
            vendas: 0,
            recebidoCents: 0,
          },
        ]
      : [];

  const toastProgress = interpolate(
    frame,
    [TY.y11.toastStart, TY.y11.toastStart + 14, TY.y11.toastEnd - 14, TY.y11.toastEnd],
    [0, 1, 1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  const breaks = [
    0,
    TY.y11.scrollEnd,
    TY.y11.typeValorEnd,
    TY.y11.calcRollEnd,
    TY.y11.validadeClick,
    TY.y11.gerarClick,
    TY.y11.zoomLinkEnd,
    TY.y11.dur,
  ];
  const zoom = interpolate(frame, breaks, [1.2, 1.5, 1.75, 1.6, 1.75, 1.6, 1.9, 1.9], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const foco = [S_VALOR, S_VALOR, S_VALOR, S_VALOR, S_VALIDADE, S_GERAR, S_URL, S_URL];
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

  const cursorPath = [
    {x: S_VALOR.x - 200, y: S_VALOR.y + 200, frame: 0},
    {x: S_VALOR.x, y: S_VALOR.y, frame: TY.y11.cursorValorEnd},
    {x: S_VALOR.x, y: S_VALOR.y, frame: TY.y11.typeValorEnd},
    {x: S_VALIDADE.x, y: S_VALIDADE.y, frame: TY.y11.cursorValidadeEnd},
    {x: S_VALIDADE.x, y: S_VALIDADE.y, frame: TY.y11.validadeChosen},
    {x: S_GERAR.x, y: S_GERAR.y, frame: TY.y11.cursorGerarEnd},
    {x: S_GERAR.x, y: S_GERAR.y, frame: TY.y11.dur},
  ];

  return (
    <AbsoluteFill>
      <Background />
      <Camera zoom={zoom} x={cam.x} y={cam.y}>
        <AbsoluteFill>
          <div style={{position: 'absolute', left: WINDOW_LEFT, top: WINDOW_TOP}}>
            <BrowserChrome url="laranja.site/app/lovable">
              <LovablePageUI scrollY={scrollY}>
                <ContasCardUI
                  email=""
                  nome=""
                  validade="Vitalício"
                  focusField="none"
                  botaoDisabled
                  contas={[CONTA_EXISTENTE]}
                />
                <LinksCardUI
                  titulo="Créditos Infinitos Lovable"
                  valor={valor}
                  validade={validade}
                  focusField={focusField}
                  caret={<Caret visible={focusField === 'valor'} />}
                  selectOpen={selectOpen}
                  hoveredOption={hoveredOption}
                  calc={calc}
                  botaoDisabled={botaoDisabled}
                  botaoPressed={botaoPressed}
                  spinner={spinner}
                  links={links}
                  linhaProgress={linhaProgress}
                />
              </LovablePageUI>
            </BrowserChrome>
          </div>
        </AbsoluteFill>
        <Cursor
          path={cursorPath}
          clickFrames={[TY.y11.valorClick, TY.y11.validadeClick, TY.y11.gerarClick]}
        />
      </Camera>

      <div style={{position: 'absolute', right: 56, top: 56}}>
        <Toast
          title="Link criado e copiado"
          value="laranja.site/pay/creditos-lovable"
          icon="zap"
          progress={toastProgress}
          highlight
        />
      </div>
    </AbsoluteFill>
  );
};
