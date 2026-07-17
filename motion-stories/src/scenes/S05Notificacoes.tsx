import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Background} from '../components/Background';
import {Camera} from '../components/Camera';
import {DesktopWindow} from '../components/DesktopWindow';
import {Toast} from '../components/Toast';
import {PainelSidebar} from '../ui/PainelSidebar';
import {DashboardUI} from '../ui/DashboardUI';
import {EASE_OUT, SPRING_POP} from '../lib/anim';
import {T} from '../lib/timings';

const WINDOW_WIDTH = 1600;
const BASE_SCALE = 0.62;
const STACK_GAP = 88;

// Foco aproximado do toast de destaque (canto superior-direito da janela,
// abaixo dos 3 toasts normais já empilhados) em coordenadas de tela
// pós-BASE_SCALE, pré zoom de câmera. Calibrado via still-verification
// (frames 130/160 — ver report da Task 12).
const TARGET_X = 931;
const TARGET_Y = 805;

type ToastDef = {
  start: number;
  title: string;
  value: string;
  icon: 'pix' | 'zap';
  highlight?: boolean;
};

const TOASTS: ToastDef[] = [
  {start: 10, title: 'PIX recebido', value: 'R$ 89,90 · Maria S.', icon: 'pix'},
  {start: 35, title: 'PIX recebido', value: 'R$ 247,00 · Pedro L.', icon: 'pix'},
  {start: 60, title: 'PIX recebido', value: 'R$ 150,00 · Ana C.', icon: 'pix'},
  {
    start: 105,
    title: 'Saque automático executado',
    value: 'R$ 13.334,22 → sua chave PIX',
    icon: 'zap',
    highlight: true,
  },
];

/**
 * Cena 5 — chuva de notificações PIX empilhando no canto superior-direito
 * do dashboard, saldo contando pra cima a cada uma, e então um toast de
 * destaque (saque automático) que zera o saldo. Sem props: consome frame
 * relativo 0-164 (T.s05.dur) internamente.
 */
export const S05Notificacoes: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  // Progresso de entrada individual de cada toast (spring própria, a partir
  // do seu frame de início). Toast.tsx já clampa em [0,1].
  const progress = TOASTS.map((t) =>
    spring({
      frame: Math.max(0, frame - t.start),
      fps,
      config: SPRING_POP,
    }),
  );

  // Empilhamento: cada toast é empurrado pra baixo pela soma do progresso
  // de entrada de TODOS os toasts mais novos que ele (0 = mais recente,
  // no topo; mais antigos descem conforme os novos chegam, suavemente).
  const stackY = TOASTS.map((_, i) => {
    let y = 0;
    for (let j = i + 1; j < TOASTS.length; j++) {
      y += STACK_GAP * Math.min(1, Math.max(0, progress[j]));
    }
    return y;
  });

  // Saldo: sobe em degraus alinhados à chegada de cada toast normal, depois
  // desce a zero quando o saque automático é executado. Cada segmento é
  // aplicado com EASE_OUT (Remotion aplica a easing por segmento quando há
  // múltiplos keyframes).
  const saldo = interpolate(
    frame,
    [0, 10, 30, 35, 55, 60, 80, 110, 140, T.s05.dur],
    [
      12847.32, 12847.32, 12937.22, 12937.22, 13184.22, 13184.22, 13334.22,
      13334.22, 0, 0,
    ],
    {easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  // Câmera: parada em 1.1x/tilt 2° a maior parte da cena; zoom sutil pro
  // toast de destaque entre 115-150.
  const zoomT = interpolate(frame, [115, 150], [0, 1], {
    easing: EASE_OUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const zoom = interpolate(zoomT, [0, 1], [1.1, 1.4]);
  // Centraliza só levemente no toast (15%) — full-center a 1.4x cortaria o
  // card de saldo, que ainda precisa estar visível drenando pra zero.
  const focusX = interpolate(zoomT, [0, 1], [TARGET_X, TARGET_X * 0.85 + 540 * 0.15]);
  const focusY = interpolate(zoomT, [0, 1], [TARGET_Y, TARGET_Y * 0.85 + 960 * 0.15]);
  const camX = (focusX - 540) / zoom - (TARGET_X - 540);
  const camY = (focusY - 960) / zoom - (TARGET_Y - 960);
  const tilt = 2;

  const toasts = (
    <div style={{position: 'relative'}}>
      {TOASTS.map((t, i) => (
        <div
          key={t.start}
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            transform: `translateY(${stackY[i]}px)`,
          }}
        >
          <Toast
            title={t.title}
            value={t.value}
            icon={t.icon}
            progress={progress[i]}
            highlight={t.highlight}
          />
        </div>
      ))}
    </div>
  );

  return (
    <AbsoluteFill>
      <Background />
      <Camera zoom={zoom} x={camX} y={camY} tilt={tilt}>
        <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
          <div
            style={{
              transform: `scale(${BASE_SCALE})`,
              transformOrigin: 'center',
            }}
          >
            <DesktopWindow width={WINDOW_WIDTH}>
              <div style={{display: 'flex', width: WINDOW_WIDTH, height: 1000}}>
                <PainelSidebar active="dashboard" />
                <DashboardUI saldo={saldo} toasts={toasts} />
              </div>
            </DesktopWindow>
          </div>
        </AbsoluteFill>
      </Camera>
    </AbsoluteFill>
  );
};
