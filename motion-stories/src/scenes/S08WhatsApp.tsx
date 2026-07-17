import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Background} from '../components/Background';
import {Camera} from '../components/Camera';
import {WhatsAppUI} from '../ui/WhatsAppUI';
import {C} from '../lib/theme';
import {EASE_INOUT, SPRING_SOFT} from '../lib/anim';
import {T} from '../lib/timings';

// Duração (em frames) do "aviso" de digitação exibido logo antes de cada
// bolha nova (exceto a primeira, que já chega visível com a entrada do
// celular, e a última, que não é seguida por mais nenhuma mensagem).
// Não é um marco de cena (não há corte nem mudança de step nesse instante),
// por isso não vive em T.s08 — é só a duração do efeito, ancorada aos
// marcos reais via subtração.
const TYPING_LEAD = 12;

/**
 * Cena 8 — conversa WhatsApp: celular entra de baixo com spring, mensagem do
 * cliente ("me passa a chave pix?") já visível ao assentar; indicador
 * "digitando…" antecede cada bolha nova; chave Pix chega em mono + ✓✓ azul;
 * cliente reage; comprovante da transferência chega (com leve zoom da
 * câmera pra dar ênfase); confirmação final "recebido! 🍊" encerra a
 * conversa. Storyboard §Cena 8 (1035–1275, relativo 0–239). Sem props:
 * consome frame relativo internamente via useCurrentFrame().
 */
export const S08WhatsApp: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  // --- Entrada do celular (0 -> screenEnterEnd): sobe de baixo com spring,
  // mesma linguagem de entrada usada nas outras cenas de UI. ---------------
  const enterProgress = spring({
    frame,
    fps,
    config: SPRING_SOFT,
    durationInFrames: T.s08.screenEnterEnd,
  });
  const enterTranslateY = interpolate(enterProgress, [0, 1], [500, 0]);
  const enterOpacity = interpolate(frame, [0, 18], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // --- Step da conversa: quantas mensagens do array fixo estão visíveis.
  // Os marcos de mudança de step são os nomeados em T.s08 (não hardcoded). --
  const stepChangeFrames = [
    T.s08.keyBubbleStart, // step 1 -> 2
    T.s08.replyBubbleStart, // step 2 -> 3
    T.s08.receiptBubbleStart, // step 3 -> 4
    T.s08.finalBubbleStart, // step 4 -> 5
  ];

  const step =
    frame < T.s08.keyBubbleStart
      ? 1
      : frame < T.s08.replyBubbleStart
        ? 2
        : frame < T.s08.receiptBubbleStart
          ? 3
          : frame < T.s08.finalBubbleStart
            ? 4
            : 5;

  // A bolha 1 (pergunta do cliente) já chega assentada junto com o celular —
  // não tem pop próprio. As demais fazem pop-in nos ~10 frames seguintes ao
  // seu marco de chegada.
  const lastStepChangeFrame = stepChangeFrames
    .filter((f) => frame >= f)
    .reduce((max, f) => Math.max(max, f), 0);

  const entranceProgress =
    step === 1
      ? 1
      : interpolate(frame - lastStepChangeFrame, [0, 10], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        });

  // --- "Digitando…" antes de cada bolha nova (exceto a primeira, que já
  // chega pronta, e depois da última, quando a conversa termina). A janela
  // antes da chave (step 1->2) usa o marco nomeado typingIndicatorStart
  // diretamente (é um trecho longo e intencional do storyboard); as demais
  // usam TYPING_LEAD frames imediatamente antes do marco de chegada. --------
  const typingWindows: Array<{start: number; end: number}> = [
    {start: T.s08.typingIndicatorStart, end: T.s08.keyBubbleStart},
    {start: T.s08.replyBubbleStart - TYPING_LEAD, end: T.s08.replyBubbleStart},
    {start: T.s08.receiptBubbleStart - TYPING_LEAD, end: T.s08.receiptBubbleStart},
    {start: T.s08.finalBubbleStart - TYPING_LEAD, end: T.s08.finalBubbleStart},
  ];

  const activeTypingWindow = typingWindows.find(
    (w) => frame >= w.start && frame < w.end,
  );

  const typingProgress = activeTypingWindow
    ? interpolate(frame, [activeTypingWindow.start, activeTypingWindow.end], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      })
    : 0;

  // --- Câmera: leve zoom-in no momento do comprovante, pra dar ênfase. -----
  const zoom = interpolate(
    frame,
    [T.s08.receiptBubbleStart, T.s08.receiptBubbleStart + 20, T.s08.finalBubbleStart],
    [1, 1.08, 1.08],
    {easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );

  // Wipe laranja saindo, preparando o corte pra cena 9.
  const wipeOpacity = interpolate(frame, [T.s08.dur - 15, T.s08.dur], [0, 0.3], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill>
      <Background />
      <Camera zoom={zoom}>
        <div
          style={{
            opacity: enterOpacity,
            transform: `translateY(${enterTranslateY}px)`,
          }}
        >
          <WhatsAppUI
            step={step}
            typingProgress={typingProgress}
            entranceProgress={entranceProgress}
          />
        </div>
      </Camera>
      <AbsoluteFill
        style={{
          background: `linear-gradient(135deg, rgba(255,255,255,0.85), ${C.brand})`,
          opacity: wipeOpacity,
          pointerEvents: 'none',
        }}
      />
    </AbsoluteFill>
  );
};
