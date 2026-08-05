import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {Background} from '../../components/Background';
import {Camera} from '../../components/Camera';
import {Caret} from '../../components/Caret';
import {BrowserChrome} from '../ui/BrowserChrome';
import {LovablePageUI} from '../ui/LovablePageUI';
import {ContasCardUI, POI_LINHA_CAMPOS_BOUNDS} from '../ui/ContasCardUI';
import {camTo, toScreen, SCREEN_CENTER, WINDOW_LEFT, WINDOW_TOP} from '../lib/layout';
import {EASE_INOUT, enter, typewriter} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

const URL_COMPLETA = 'laranja.site/app/lovable';

// POIs de câmera desta cena, em coordenadas de tela.
const POI_BANNER = toScreen(880, 300);

// POI_CARD é o enquadramento final desta cena — e o INICIAL da Y06 (corte
// invisível, a próxima cena herda zoom 1.5x + este POI via
// `Y05_ENQUADRAMENTO_FINAL`, exportado abaixo). O plano original chutava
// `toScreen(POI_EMAIL).x + 300`; still no frame 860 mostrou o botão
// "Criar conta" cortado à direita. Uma primeira correção (centro entre
// POI_EMAIL e POI_BOTAO_CRIAR) piorou: usar o CENTRO dos campos em vez da
// BORDA deles empurra o alvo pra direita demais — still seguinte mostrou
// "E-MAIL DA CONTA"/"Crie contas" cortados à esquerda com folga enorme
// sobrando à direita do botão.
// O ponto certo é o centro entre a borda ESQUERDA do campo E-mail e a
// borda DIREITA do botão — as duas pontas reais da linha de campos.
// `POI_LINHA_CAMPOS_BOUNDS` (exportado por ContasCardUI.tsx) já entrega
// essas duas pontas prontas, em coordenadas locais — zero números mágicos
// (EMAIL_W/BOTAO_W) duplicados aqui. Verificado por still no frame 860
// (Step 3): margens ~118px simétricas dos dois lados a zoom~1.48.
const rowLeftScreen = toScreen(POI_LINHA_CAMPOS_BOUNDS.left, POI_LINHA_CAMPOS_BOUNDS.cy);
const rowRightScreen = toScreen(POI_LINHA_CAMPOS_BOUNDS.right, POI_LINHA_CAMPOS_BOUNDS.cy);
const POI_CARD = {
  x: (rowLeftScreen.x + rowRightScreen.x) / 2,
  y: rowLeftScreen.y,
};

// Contrato de corte invisível entre Y05 e Y06: o enquadramento final desta
// cena (zoom + POI) é o inicial da próxima. A Y06 deve IMPORTAR este
// símbolo e iniciar sua câmera exatamente nesses valores, em vez de
// re-derivar ou re-chutar — é exatamente o que o finding do review pedia
// pra evitar a divergência silenciosa entre as duas cenas.
export const Y05_ENQUADRAMENTO_FINAL = {zoom: 1.5, poi: POI_CARD};

/**
 * Y05 — a janela entra, a URL é digitada, a página carrega e a câmera
 * conduz do banner até o card "Minhas contas", que é onde a Y06 começa.
 * O enquadramento final desta cena é o inicial da Y06 (corte invisível).
 */
export const Y05AbrirPainel: React.FC = () => {
  const frame = useCurrentFrame();

  const entrada = enter(frame, 0, TY.y05.windowEnterEnd);
  const url = typewriter(URL_COMPLETA, frame, TY.y05.urlTypeStart, 2);
  const digitando = frame >= TY.y05.urlTypeStart && frame < TY.y05.enterFrame;
  const carregado = frame >= TY.y05.skeletonEnd;

  // Blur de entrada: a janela chega desfocada e assenta.
  const blur = interpolate(frame, [0, TY.y05.windowEnterEnd], [14, 0], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Fade suave do conteúdo real assim que o skeleton sai. `enter()` parte de
  // 0 exatamente no frame de troca — como o skeleton já sumiu nesse mesmo
  // frame (condicional `carregado`), isso produzia 1 frame totalmente preto
  // (still no frame 756 = skeletonEnd exato flagrou). Partir de 0.4 em vez
  // de 0 evita o flash e ainda preserva o materializar suave.
  const conteudoFade = interpolate(frame, [TY.y05.skeletonEnd, TY.y05.skeletonEnd + 10], [0.4, 1], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const breaks = [
    0,
    TY.y05.panBannerStart,
    TY.y05.panContasStart,
    TY.y05.holdStart,
    TY.y05.dur,
  ];
  const zoom = interpolate(frame, breaks, [1, 1, 1.2, 1.45, 1.5], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const focusX = interpolate(
    frame,
    breaks,
    [SCREEN_CENTER.x, POI_BANNER.x, POI_BANNER.x, POI_CARD.x, POI_CARD.x],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const focusY = interpolate(
    frame,
    breaks,
    [SCREEN_CENTER.y, POI_BANNER.y, POI_BANNER.y, POI_CARD.y, POI_CARD.y],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const cam = camTo({x: focusX, y: focusY});

  return (
    <AbsoluteFill>
      <Background />
      <Camera zoom={zoom} x={cam.x} y={cam.y}>
        <AbsoluteFill>
          <div
            style={{
              position: 'absolute',
              left: WINDOW_LEFT,
              top: WINDOW_TOP,
              opacity: entrada,
              filter: `blur(${blur}px)`,
              transform: `translateY(${(1 - entrada) * 90}px)`,
            }}
          >
            <BrowserChrome url={url} caret={<Caret visible={digitando} />}>
              {carregado ? (
                <div style={{opacity: conteudoFade}}>
                  <LovablePageUI>
                    <ContasCardUI
                      email=""
                      nome=""
                      validade="30 dias"
                      focusField="none"
                      contas={[]}
                    />
                  </LovablePageUI>
                </div>
              ) : (
                <SkeletonPagina />
              )}
            </BrowserChrome>
          </div>
        </AbsoluteFill>
      </Camera>
    </AbsoluteFill>
  );
};

/** Placeholder de carregamento: blocos cinza no lugar do conteúdo real. */
const SkeletonPagina: React.FC = () => (
  <div style={{position: 'absolute', inset: 0, background: '#050505', padding: '36px 80px'}}>
    {[320, 520, 300, 300].map((w, i) => (
      <div
        key={i}
        style={{
          height: i === 2 ? 300 : 28,
          width: i === 2 ? '100%' : w,
          marginTop: i === 0 ? 0 : 18,
          borderRadius: i === 2 ? 24 : 8,
          background: 'rgba(255,255,255,0.05)',
        }}
      />
    ))}
  </div>
);
