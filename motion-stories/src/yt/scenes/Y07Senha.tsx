import {AbsoluteFill, Easing, interpolate, useCurrentFrame} from 'remotion';
import {Background} from '../../components/Background';
import {Camera} from '../../components/Camera';
import {Cursor} from '../../components/Cursor';
import {Toast} from '../../components/Toast';
import {BrowserChrome} from '../ui/BrowserChrome';
import {LovablePageUI} from '../ui/LovablePageUI';
import {ContasCardUI, POI_BOTAO_CRIAR, POI_COPIAR, POI_SENHA} from '../ui/ContasCardUI';
import {camTo, toScreen, WINDOW_LEFT, WINDOW_TOP} from '../lib/layout';
import {EASE_OUT, enter} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

// Só pro pan botão→senha (0→blocoRevealEnd): mais agressiva que EASE_OUT.
// `senhaProgress` (via `enter()`, EASE_OUT) já satura opacidade em ~60% do
// caminho e a altura some quase toda por volta de 60-70% do trajeto — mesmo
// usando EASE_OUT pro pan (curva idêntica à do reveal), a câmera só some
// horizontalmente o suficiente pra não cortar o ícone/aviso lá por ~80-85%
// do trajeto de blocoRevealEnd (medido nos stills, não só na matemática:
// zoom 1.7 cobre só ~1129px de 1920/1.7, e o bloco tem 1600px). Uma curva
// ainda mais na cara reduz a janela de corte residual de ~7 frames pra ~3-4
// sem virar um corte instantâneo (frame 0 continua exatamente em S_BOTAO,
// preservando a emenda 1379→1380).
const PAN_SNAP = Easing.bezier(0.05, 1, 0.1, 1);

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
  // Revisão de findings (still 1390): o pan botão→senha usava EASE_INOUT
  // (lenta no início) enquanto `senhaProgress` usa EASE_OUT via `enter()`
  // (dispara rápido). No meio do trajeto 0→blocoRevealEnd o texto já tinha
  // aparecido quase todo mas a câmera ainda estava perto do botão — cortava
  // o ícone do aviso e a borda esquerda da linha da credencial (texto
  // partido no meio da palavra). Trocar a curva do pan pra EASE_OUT alinha
  // as duas progressões o tempo todo (não só nas pontas 0 e 26), porque
  // ambas aceleram e desaceleram juntas. Vale pro resto da choreografia
  // também (zoom-in, swish e pullback) — mesma curva usada em `enter()`,
  // consistente com o resto do vídeo.
  const panStart = TY.y07.avisoPulseStart + 8; // segura ~16f na senha (cobre o início do pulso) antes de partir pro ícone
  const panEnd = TY.y07.copyClick - 17; // chega com 17f de folga (>=15 exigidas) antes do clique
  const breaks = [
    0,
    TY.y07.blocoRevealEnd,
    TY.y07.zoomCredEnd,
    panStart,
    panEnd,
    TY.y07.copyClick,
    TY.y07.pullbackStart,
    TY.y07.dur,
  ];
  // Zoom fica em 1.7 (mesmo da Y06) durante a panorâmica inicial — só fecha
  // pra 2.1 depois que a câmera já pousou em cima da credencial, senão o
  // zoom-in soma com o pan e acelera demais o primeiro trecho. Do resto em
  // diante o zoom já é 2.1 (senha e copiar precisam do mesmo close-up). O
  // swish senha→copiar (panStart→panEnd) ganhou ~15 frames a mais que a
  // versão anterior (40→55) esticando pra trás (panStart mais cedo) e pra
  // frente (panEnd mais tarde, ainda respeitando os 15f de descanso do
  // cursor) — o mesmo trajeto de ~1240px locais fica mais respirado.
  const zoom = interpolate(frame, breaks, [1.7, 1.7, 2.1, 2.1, 2.1, 2.1, 2.1, 1.55], {
    easing: EASE_OUT,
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
  // O pan botão→senha (breaks[0]→breaks[1]) usa `PAN_SNAP`; o resto da
  // choreografia (zoom-in, hold, swish, pullback) usa `EASE_OUT` — por isso
  // dois `interpolate` combinados em vez de um só com uma curva pra tudo.
  const focusXRest = interpolate(frame, breaks, foco.map((p) => p.x), {
    easing: EASE_OUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const focusYRest = interpolate(frame, breaks, foco.map((p) => p.y), {
    easing: EASE_OUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const focusXSnap = interpolate(frame, [0, TY.y07.blocoRevealEnd], [S_BOTAO.x, S_SENHA.x], {
    easing: PAN_SNAP,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const focusYSnap = interpolate(frame, [0, TY.y07.blocoRevealEnd], [S_BOTAO.y, S_SENHA.y], {
    easing: PAN_SNAP,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const focusX = frame < TY.y07.blocoRevealEnd ? focusXSnap : focusXRest;
  const focusY = frame < TY.y07.blocoRevealEnd ? focusYSnap : focusYRest;
  const cam = camTo({x: focusX, y: focusY});

  // Mesma emenda que a câmera: a Y06 termina com o cursor sobre o botão
  // "Criar conta" (S_BOTAO). Partir de um ponto arbitrário perto da senha
  // teletransportava o ponteiro no corte 1379→1380. Ele sai do botão, passa
  // perto da credencial enquanto ela revela (repouso em blocoRevealEnd+20),
  // segura aí enquanto a câmera também segura (mesmo `panStart` de cima) e
  // só então desliza até o ícone de copiar — chegando junto com a câmera em
  // `panEnd`, senão o clique acontece com o cursor fora do quadro. O cursor
  // continua na curva EASE_INOUT própria do componente `Cursor` (não dá pra
  // trocar sem editar `src/components/`, fora de escopo) — não há corte de
  // texto em jogo aqui, só a câmera precisa da curva alinhada ao reveal.
  const cursorPath = [
    {x: S_BOTAO.x, y: S_BOTAO.y, frame: 0},
    {x: S_SENHA.x - 300, y: S_SENHA.y + 160, frame: TY.y07.blocoRevealEnd + 20},
    {x: S_SENHA.x - 300, y: S_SENHA.y + 160, frame: panStart},
    {x: S_COPIAR.x, y: S_COPIAR.y, frame: panEnd},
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
