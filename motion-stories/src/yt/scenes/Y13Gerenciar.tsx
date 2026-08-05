import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {Background} from '../../components/Background';
import {Camera} from '../../components/Camera';
import {Cursor} from '../../components/Cursor';
import {BrowserChrome} from '../ui/BrowserChrome';
import {LovablePageUI} from '../ui/LovablePageUI';
import {ContasCardUI, POI_LINHA_ACOES} from '../ui/ContasCardUI';
import {camTo, toScreen, SCREEN_CENTER, WINDOW_LEFT, WINDOW_TOP} from '../lib/layout';
import {EASE_INOUT} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

const S_ACOES = toScreen(POI_LINHA_ACOES.x, POI_LINHA_ACOES.y);
// Os três botões ficam lado a lado. Os deslocamentos do brief (-190/-60/+90)
// eram chute — pixel scan no still flat (frame 3380, zoom=1/cam=0, Task 14)
// achou os botões em local x=1322/1421/1530 (bordas 1359-1445, 1462-1541,
// 1558-1663 em tela), contra POI_LINHA_ACOES.x=1456: offsets reais
// -134/-35/+75, não -190/-60/+90. Confirmado com marcadores de debug
// sobrepostos ao still — os três caem exatamente no centro dos botões.
const S_MAIS30 = {x: S_ACOES.x - 134, y: S_ACOES.y};
const S_VITALICIA = {x: S_ACOES.x - 35, y: S_ACOES.y};
const S_DESVINCULAR = {x: S_ACOES.x + 75, y: S_ACOES.y};

/**
 * Y13 — o que dá pra fazer depois de vender: estender, tornar vitalícia e
 * desvincular o dispositivo (o caso "o cliente trocou de PC").
 */
export const Y13Gerenciar: React.FC = () => {
  const frame = useCurrentFrame();

  const validade =
    frame >= TY.y13.clickVitalicia
      ? 'Vitalício'
      : frame >= TY.y13.click30
        ? '04/10/2026'
        : '04/09/2026';

  const device: 'Dispositivo vinculado' | 'Sem dispositivo' =
    frame >= TY.y13.clickDesvincular ? 'Sem dispositivo' : 'Dispositivo vinculado';

  const pressedAction =
    frame >= TY.y13.clickDesvincular && frame < TY.y13.clickDesvincular + 6
      ? ('desvincular' as const)
      : frame >= TY.y13.clickVitalicia && frame < TY.y13.clickVitalicia + 6
        ? ('vitalicia' as const)
        : frame >= TY.y13.click30 && frame < TY.y13.click30 + 6
          ? ('mais30' as const)
          : null;

  // O brief original fechava a câmera em 1.4→1.7 centrada só no cluster de
  // botões (camTo(S_ACOES)). Still de verificação (frame 3390, zoom~1.7)
  // mostrou o e-mail/data/chip de dispositivo — a linha INTEIRA à esquerda
  // dos botões — inteiramente fora do quadro: a área que devia provar "a
  // data rolou" ou "virou Sem dispositivo" nunca aparece. Mesma armadilha
  // que a Y12Venda já bateu nessa linha ("~1700px em 1920 de tela") e
  // resolveu com zoom capado ~1.15. Aqui o centro focal é o MEIO da linha
  // (e-mail à esquerda até o cluster de botões à direita) em vez do cluster
  // sozinho — texto_esquerda local x=124, cluster_direita local x=1636,
  // ponto médio local x=880 = VIEWPORT_W/2, que cai exatamente em
  // SCREEN_CENTER.x (o card já é centralizado na janela). Zoom capado em
  // 1.19 (960/1.19≈807px de meia-largura visível contra 756px necessários,
  // ~50px de folga de cada lado) garante as duas pontas da linha sempre
  // visíveis, com pequenos "punches" nos três cliques pra não ficar estático
  // por mais de 90 frames (regra do vídeo) e pra pontuar cada ação.
  const S_ROW_CENTER = {x: SCREEN_CENTER.x, y: S_ACOES.y};
  const zoomBreaks = [
    0,
    TY.y13.hoverLinhaStart,
    TY.y13.botoesStaggerStart,
    TY.y13.cursor30End,
    TY.y13.click30,
    TY.y13.click30 + 20,
    TY.y13.cursorVitaliciaEnd,
    TY.y13.clickVitalicia,
    TY.y13.clickVitalicia + 20,
    TY.y13.cursorDesvincularEnd,
    TY.y13.clickDesvincular,
    TY.y13.clickDesvincular + 20,
    TY.y13.pullbackStart,
    TY.y13.dur,
  ];
  const zoomValues = [1.05, 1.08, 1.15, 1.15, 1.19, 1.15, 1.15, 1.19, 1.15, 1.15, 1.19, 1.15, 1.1, 1.02];
  const zoom = interpolate(frame, zoomBreaks, zoomValues, {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const cam = camTo(S_ROW_CENTER);

  const cursorPath = [
    {x: S_ACOES.x - 320, y: S_ACOES.y + 140, frame: 0},
    {x: S_MAIS30.x, y: S_MAIS30.y, frame: TY.y13.cursor30End},
    {x: S_MAIS30.x, y: S_MAIS30.y, frame: TY.y13.dataRollEnd},
    {x: S_VITALICIA.x, y: S_VITALICIA.y, frame: TY.y13.cursorVitaliciaEnd},
    {x: S_VITALICIA.x, y: S_VITALICIA.y, frame: TY.y13.infinityDataEnd},
    {x: S_DESVINCULAR.x, y: S_DESVINCULAR.y, frame: TY.y13.cursorDesvincularEnd},
    {x: S_DESVINCULAR.x, y: S_DESVINCULAR.y, frame: TY.y13.dur},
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
                  email=""
                  nome=""
                  validade="Vitalício"
                  focusField="none"
                  botaoDisabled
                  hoveredRow={frame >= TY.y13.hoverLinhaStart ? 0 : null}
                  pressedAction={pressedAction}
                  contas={[
                    {
                      email: 'comprador@gmail.com',
                      validade,
                      origem: 'Venda',
                      device,
                    },
                  ]}
                />
              </LovablePageUI>
            </BrowserChrome>
          </div>
        </AbsoluteFill>
        <Cursor
          path={cursorPath}
          clickFrames={[TY.y13.click30, TY.y13.clickVitalicia, TY.y13.clickDesvincular]}
        />
      </Camera>
    </AbsoluteFill>
  );
};
