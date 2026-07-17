import {Check, CheckCheck, ChevronLeft, Video, Phone, MoreVertical} from 'lucide-react';
import {interpolate} from 'remotion';
import {fontMono, fontSans} from '../lib/theme';

type Message =
  | {side: 'left' | 'right'; text: string; mono?: boolean}
  | {side: 'left'; receipt: true};

const MESSAGES: Message[] = [
  {side: 'left', text: 'me passa a chave pix?'},
  {side: 'right', text: 'a3f9c2e1-7b4d-4e88-9f21-c0d5a6b83e47', mono: true},
  {side: 'left', text: 'opa, agora ficou fácil 🙌'},
  {side: 'left', receipt: true},
  {side: 'right', text: 'recebido! 🍊'},
];

const WA = {
  chatBg: '#0b141a',
  received: '#202c33',
  sent: '#005c4b',
  header: '#202c33',
  checkBlue: '#53bdeb',
};

type WhatsAppUIProps = {
  step: number;
  typingProgress: number;
};

/**
 * Mock estático de tela de conversa do WhatsApp (dark mode), usado como
 * "prova social" na cena da chave Pix. Componente puro: sem useState, sem
 * handlers, sem useCurrentFrame — `step` (0-5) controla quantas mensagens
 * do array fixo `MESSAGES` estão visíveis.
 *
 * Mensagens já assentadas (index < step-1) renderizam estáticas, em repouso
 * (opacity 1, scale 1). A mensagem mais nova (index === step-1) entra com
 * pop (scale 0.9→1 + translateY 12→0 + fade), com progresso derivado de
 * `typingProgress` via `entranceProgress = interpolate(typingProgress, [0,1],
 * [1,0], clamp)` — ou seja, entranceProgress = 0 enquanto ainda "digitando"
 * (typingProgress alto) e sobe a 1 conforme typingProgress cai a 0 (mensagem
 * pousada). Uma vez em 1, fica clampado em 1 mesmo que `typingProgress` volte
 * a subir na janela de digitação da PRÓXIMA mensagem, porque nesse ponto
 * `step` já avançou e essa bolha deixou de ser a mais nova (cai no ramo "em
 * repouso" acima, sempre opacity 1). Isso evita o caso-limite em que a
 * mensagem mais nova ficaria invisível no frame em que `typingProgress`
 * volta a 0 — o card nunca fica invisível, só "ainda não pousado" (opacity<1)
 * enquanto typingProgress > 0. `typingProgress` (0-1) também dirige a bolha
 * "digitando..." (3 dots com opacidade em fase, função pura — sem
 * `useCurrentFrame`), mostrada apenas quando `typingProgress > 0 && step < 5`.
 */
export const WhatsAppUI: React.FC<WhatsAppUIProps> = ({step, typingProgress}) => {
  const clampedStep = Math.min(5, Math.max(0, step));
  const visible = MESSAGES.slice(0, clampedStep);
  const showTyping = typingProgress > 0 && clampedStep < 5;
  const t = Math.min(1, Math.max(0, typingProgress));
  // Entrada (pop-in) da bolha mais nova (index === clampedStep-1): progride de
  // 0 (ainda "digitando", typingProgress alto) a 1 (mensagem pousada,
  // typingProgress === 0). Mapeamento intencionalmente invertido em relação a
  // `typingProgress` — ver comentário da doc do componente abaixo.
  // Piso em 0.6: dentro da MESMA janela, depois que esta bolha já pousou
  // (typingProgress=0 no instante em que `step` incrementa), `typingProgress`
  // volta a subir de novo para animar os dots de digitação da PRÓXIMA
  // mensagem — sem um relógio de frame, não dá pra distinguir "essa bolha
  // ainda chegando" de "typingProgress subindo por causa da próxima
  // digitação" usando só {step, typingProgress}. O piso evita que a bolha já
  // pousada esmaeça quase a zero por causa desse reuso; a chegada real
  // (typingProgress===0, instante em que `step` incrementa) continua sempre
  // batendo em entranceProgress=1 (pop completo), sem regressão nenhuma.
  const entranceProgress = Math.max(
    0.6,
    interpolate(typingProgress, [0, 1], [1, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }),
  );

  return (
    <div
      style={{
        width: 1080,
        height: 1920,
        boxSizing: 'border-box',
        background: '#000',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: fontSans,
      }}
    >
      {/* Frame do celular */}
      <div
        style={{
          position: 'relative',
          width: 1080 * 0.78,
          height: 1920 * 0.78,
          borderRadius: 48,
          overflow: 'hidden',
          background: WA.chatBg,
          border: '2px solid rgba(255,255,255,0.08)',
          boxShadow: '0 40px 100px rgba(0,0,0,0.6)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Status bar / notch */}
        <div
          style={{
            flexShrink: 0,
            height: 44,
            background: WA.header,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
          }}
        >
          <div
            style={{
              position: 'absolute',
              top: 8,
              left: '50%',
              transform: 'translateX(-50%)',
              width: 140,
              height: 22,
              borderRadius: 14,
              background: '#000',
            }}
          />
        </div>

        {/* Header do chat */}
        <div
          style={{
            flexShrink: 0,
            background: WA.header,
            padding: '10px 16px',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <ChevronLeft size={22} color="rgba(255,255,255,0.85)" />
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: '50%',
              background: 'linear-gradient(160deg,#3a4a54,#26333c)',
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0,
            }}
          >
            <span style={{color: 'rgba(255,255,255,0.85)', fontSize: 17, fontWeight: 600}}>C</span>
          </div>
          <div style={{flex: 1, minWidth: 0}}>
            <p
              style={{
                margin: 0,
                fontSize: 16,
                fontWeight: 600,
                color: 'white',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              Cliente
            </p>
            <p style={{margin: 0, fontSize: 12, color: 'rgba(255,255,255,0.5)'}}>online</p>
          </div>
          <Video size={19} color="rgba(255,255,255,0.7)" />
          <Phone size={17} color="rgba(255,255,255,0.7)" style={{marginLeft: 14}} />
          <MoreVertical size={19} color="rgba(255,255,255,0.7)" style={{marginLeft: 14}} />
        </div>

        {/* Corpo do chat */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            position: 'relative',
            background: WA.chatBg,
            backgroundImage:
              'radial-gradient(rgba(255,255,255,0.025) 1px, transparent 1px)',
            backgroundSize: '18px 18px',
            padding: '18px 14px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
            gap: 8,
          }}
        >
          {visible.map((msg, i) => (
            <Bubble
              key={i}
              msg={msg}
              entranceProgress={i === clampedStep - 1 ? entranceProgress : 1}
            />
          ))}

          {showTyping ? <TypingBubble progress={t} /> : null}
        </div>
      </div>
    </div>
  );
};

const Bubble: React.FC<{msg: Message; entranceProgress: number}> = ({
  msg,
  entranceProgress,
}) => {
  const isRight = msg.side === 'right';

  const wrapperStyle: React.CSSProperties = {
    display: 'flex',
    justifyContent: isRight ? 'flex-end' : 'flex-start',
  };

  const entranceStyle: React.CSSProperties = {
    opacity: entranceProgress,
    transform: `scale(${0.9 + 0.1 * entranceProgress}) translateY(${
      12 * (1 - entranceProgress)
    }px)`,
  };

  if (!('text' in msg)) {
    return (
      <div style={wrapperStyle}>
        <div style={entranceStyle}>
          <ReceiptCard />
        </div>
      </div>
    );
  }

  return (
    <div style={wrapperStyle}>
      <div
        style={{
          maxWidth: '78%',
          background: isRight ? WA.sent : WA.received,
          borderRadius: 12,
          borderTopRightRadius: isRight ? 2 : 12,
          borderTopLeftRadius: isRight ? 12 : 2,
          padding: '8px 10px 6px',
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
          ...entranceStyle,
        }}
      >
        <p
          style={{
            margin: 0,
            fontFamily: msg.mono ? fontMono : fontSans,
            fontSize: msg.mono ? 15 : 16,
            lineHeight: 1.4,
            color: 'rgba(255,255,255,0.95)',
            wordBreak: msg.mono ? 'break-all' : 'normal',
          }}
        >
          {msg.text}
        </p>
        <div
          style={{
            alignSelf: 'flex-end',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <span style={{fontSize: 11, color: 'rgba(255,255,255,0.5)'}}>11:42</span>
          {isRight ? <CheckCheck size={14} color={WA.checkBlue} /> : null}
        </div>
      </div>
    </div>
  );
};

const ReceiptCard: React.FC = () => (
  <div
    style={{
      maxWidth: '82%',
      background: WA.received,
      borderRadius: 12,
      borderTopLeftRadius: 2,
      padding: 14,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 8,
      textAlign: 'center',
    }}
  >
    <div
      style={{
        width: 44,
        height: 44,
        borderRadius: '50%',
        background: 'rgba(52,211,153,0.15)',
        display: 'grid',
        placeItems: 'center',
      }}
    >
      <Check size={24} color="#34d399" />
    </div>
    <p style={{margin: 0, fontSize: 14, color: 'rgba(255,255,255,0.6)'}}>
      Comprovante de transferência
    </p>
    <p style={{margin: 0, fontSize: 24, fontWeight: 700, color: 'white'}}>R$ 350,00</p>
    <p style={{margin: 0, fontSize: 13, fontWeight: 600, color: '#34d399'}}>✓ concluído</p>
    <span style={{marginTop: 2, alignSelf: 'flex-end', fontSize: 11, color: 'rgba(255,255,255,0.5)'}}>
      11:43
    </span>
  </div>
);

const TypingBubble: React.FC<{progress: number}> = ({progress}) => (
  <div style={{display: 'flex', justifyContent: 'flex-start'}}>
    <div
      style={{
        background: WA.received,
        borderRadius: 12,
        borderTopLeftRadius: 2,
        padding: '12px 14px',
        display: 'flex',
        alignItems: 'center',
        gap: 5,
      }}
    >
      {[0, 1, 2].map((i) => {
        // fase deslocada por dot, pura em função de `progress` (0-1) — sem
        // useCurrentFrame; a cena controla o avanço do tempo.
        const phase = progress * Math.PI * 2 + i * (Math.PI / 1.5);
        const dotOpacity = interpolate(Math.sin(phase), [-1, 1], [0.25, 1]);
        return (
          <span
            key={i}
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: 'rgba(255,255,255,0.85)',
              opacity: dotOpacity,
            }}
          />
        );
      })}
    </div>
  </div>
);
