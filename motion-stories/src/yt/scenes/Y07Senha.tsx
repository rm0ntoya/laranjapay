import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {Background} from '../../components/Background';
import {Camera} from '../../components/Camera';
import {Cursor} from '../../components/Cursor';
import {Toast} from '../../components/Toast';
import {BrowserChrome} from '../ui/BrowserChrome';
import {LovablePageUI} from '../ui/LovablePageUI';
import {ContasCardUI, POI_BOTAO_CRIAR, POI_COPIAR, POI_SENHA} from '../ui/ContasCardUI';
import {camTo, toScreen, WINDOW_LEFT, WINDOW_TOP} from '../lib/layout';
import {EASE_INOUT, enter} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

const S_SENHA = toScreen(POI_SENHA.x, POI_SENHA.y);
const S_COPIAR = toScreen(POI_COPIAR.x, POI_COPIAR.y);
// A Y06 termina com a câmera fechada no botão "Criar conta" (zoom 1.7,
// focada em POI_BOTAO_CRIAR). Sem esse ponto de partida, o frame 0 desta
// cena já nasce olhando pra POI_SENHA — um corte seco de ~800px, visto
// direto no still 1379→1380 (ver task-10-report.md). A câmera parte daqui
// e pana até a credencial enquanto o bloco revela.
const S_BOTAO = toScreen(POI_BOTAO_CRIAR.x, POI_BOTAO_CRIAR.y);

const CONTA = {
  email: 'cliente@exemplo.com',
  validade: 'Vitalício',
  origem: 'Manual' as const,
  device: 'Sem dispositivo' as const,
};

/**
 * Y07 — o bloco laranja da credencial. O aviso pulsa porque a senha não é
 * recuperável (é literalmente o que o texto do produto diz), e o vídeo
 * precisa que isso registre antes do copiar.
 */
export const Y07Senha: React.FC = () => {
  const frame = useCurrentFrame();

  const senhaProgress = enter(frame, 0, TY.y07.blocoRevealEnd);
  const copied = frame >= TY.y07.copiedStart;

  // Pulso do aviso: senoide suave, só depois que o bloco terminou de abrir.
  const pulse =
    frame >= TY.y07.avisoPulseStart ? 0.85 + Math.sin((frame - TY.y07.avisoPulseStart) / 6) * 0.15 : 1;

  const toastProgress = interpolate(
    frame,
    [TY.y07.toastStart, TY.y07.toastStart + 14, TY.y07.toastEnd - 14, TY.y07.toastEnd],
    [0, 1, 1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  // POI_SENHA e POI_COPIAR ficam a ~1240px LOCAIS um do outro — o GlassCard
  // ocupa a largura toda do viewport e o ícone de copiar encosta na borda
  // direita enquanto a senha fica perto da esquerda. Em zoom 2.1 isso é bem
  // mais que a largura visível (1920/2.1≈914px): manter o foco em S_SENHA
  // até `copyClick`, como o plano original tinha, deixava POI_COPIAR — e o
  // clique inteiro, ripple e ✓ — fora do quadro (confirmado nos stills
  // 1442/1460/1510: o ícone nunca aparece). A câmera precisa panar pra
  // S_COPIAR ANTES do clique, não só fechar em S_SENHA.
  const pullback = {x: (S_SENHA.x + S_COPIAR.x) / 2, y: S_SENHA.y};
  const panStart = TY.y07.avisoPulseStart + 20; // segura na senha um pouco depois do pulso começar
  const breaks = [
    0,
    TY.y07.blocoRevealEnd,
    TY.y07.zoomCredEnd,
    panStart,
    TY.y07.cursorCopyEnd,
    TY.y07.copyClick,
    TY.y07.pullbackStart,
    TY.y07.dur,
  ];
  // Zoom fica em 1.7 (mesmo da Y06) durante a panorâmica inicial — só fecha
  // pra 2.1 depois que a câmera já pousou em cima da credencial, senão o
  // zoom-in soma com o pan e acelera demais o primeiro trecho. Do resto em
  // diante o zoom já é 2.1 (senha e copiar precisam do mesmo close-up).
  const zoom = interpolate(frame, breaks, [1.7, 1.7, 2.1, 2.1, 2.1, 2.1, 2.1, 1.55], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const foco = [
    S_BOTAO,
    S_SENHA,
    S_SENHA,
    S_SENHA,
    S_COPIAR,
    S_COPIAR,
    S_COPIAR,
    pullback,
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

  // Mesma emenda que a câmera: a Y06 termina com o cursor sobre o botão
  // "Criar conta" (S_BOTAO). Partir de um ponto arbitrário perto da senha
  // teletransportava o ponteiro no corte 1379→1380. Ele sai do botão, passa
  // perto da credencial enquanto ela revela (repouso em blocoRevealEnd+20),
  // segura aí enquanto a câmera também segura (mesmo `panStart` de cima) e
  // só então desliza até o ícone de copiar — chegando junto com a câmera em
  // `cursorCopyEnd`, senão o clique acontece com o cursor fora do quadro.
  const cursorPath = [
    {x: S_BOTAO.x, y: S_BOTAO.y, frame: 0},
    {x: S_SENHA.x - 300, y: S_SENHA.y + 160, frame: TY.y07.blocoRevealEnd + 20},
    {x: S_SENHA.x - 300, y: S_SENHA.y + 160, frame: panStart},
    {x: S_COPIAR.x, y: S_COPIAR.y, frame: TY.y07.cursorCopyEnd},
    {x: S_COPIAR.x, y: S_COPIAR.y, frame: TY.y07.dur},
  ];

  return (
    <AbsoluteFill>
      <Background />
      <Camera zoom={zoom} x={cam.x} y={cam.y}>
        <AbsoluteFill>
          <div style={{position: 'absolute', left: WINDOW_LEFT, top: WINDOW_TOP}}>
            <BrowserChrome url="laranja.site/app/lovable">
              <LovablePageUI>
                <div style={{filter: `drop-shadow(0 0 ${18 * (pulse - 0.7)}px rgba(255,106,0,0.55))`}}>
                  <ContasCardUI
                    email=""
                    nome=""
                    validade="Vitalício"
                    focusField="none"
                    botaoDisabled
                    senha={{email: CONTA.email, password: 'Xk7#mQ2p'}}
                    senhaProgress={senhaProgress}
                    copied={copied}
                    contas={[CONTA]}
                  />
                </div>
              </LovablePageUI>
            </BrowserChrome>
          </div>
        </AbsoluteFill>
        <Cursor path={cursorPath} clickFrames={[TY.y07.copyClick]} />
      </Camera>

      <div style={{position: 'absolute', right: 56, top: 56}}>
        <Toast
          title="Credencial copiada"
          value="cliente@exemplo.com"
          icon="zap"
          progress={toastProgress}
          highlight
        />
      </div>
    </AbsoluteFill>
  );
};
