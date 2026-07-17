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
  entranceProgress: number;
};

/**
 * Mock estático de tela de conversa do WhatsApp (dark mode), usado como
 * "prova social" na cena da chave Pix. Componente puro: sem useState, sem
 * handlers, sem useCurrentFrame — `step` (0-5) controla quantas mensagens
 * do array fixo `MESSAGES` estão visíveis.
 *
 * Arquitetura (2ª correção): `entranceProgress` é um prop explícito (0→1),
 * calculado pela CENA CHAMADORA por frame, e aplicado SOMENTE à bolha mais
 * nova (`index === step-1`): opacity = entranceProgress, scale = 0.9 +
 * 0.1*entranceProgress, translateY = 12*(1-entranceProgress). Todas as
 * bolhas anteriores (`index < step-1`) renderizam sempre em repouso
 * (opacity 1, scale 1, translateY 0).
 *
 * Por que não derivar isso de `typingProgress` (tentativa anterior): o
 * componente é puro e só recebe {step, typingProgress} — sem relógio de
 * frame, não há como diferenciar "esta bolha está entrando agora" de
 * "typingProgress está subindo de novo para animar os dots da PRÓXIMA
 * mensagem". A re-revisão traçou a fórmula anterior
 * (`max(0.6, interpolate(typingProgress,[0,1],[1,0]))`) e mostrou que ela é
 * estruturalmente impossível: no frame exato em que a bolha aparece,
 * typingProgress é sempre 0 (acabou de resetar), logo entranceProgress já
 * nasce em 1 (sem pop nenhum) — e depois, quando typingProgress volta a
 * subir para os dots da próxima mensagem, isso arrastava a bolha JÁ CHEGADA
 * para baixo, produzindo o efeito invertido (esmaecer depois de aparecer,
 * em vez de aparecer com pop). Um prop explícito resolve isso na raiz: quem
 * decide "quanto essa bolha já pousou" é a cena, que tem acesso ao frame.
 *
 * `typingProgress` mantém seu único papel original: dirigir a bolha
 * "digitando..." (3 dots com opacidade em fase, função pura — sem
 * `useCurrentFrame`), mostrada apenas quando `typingProgress > 0 && step < 5`.
 */
export const WhatsAppUI: React.FC<WhatsAppUIProps> = ({
  step,
  typingProgress,
  entranceProgress,
}) => {
  const clampedStep = Math.min(5, Math.max(0, step));
  const visible = MESSAGES.slice(0, clampedStep);
  const showTyping = typingProgress > 0 && clampedStep < 5;
  const t = Math.min(1, Math.max(0, typingProgress));
  const clampedEntrance = Math.min(1, Math.max(0, entranceProgress));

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
            padding: '22px 34px',
            display: 'flex',
            alignItems: 'center',
            gap: 22,
          }}
        >
          <ChevronLeft size={48} color="rgba(255,255,255,0.85)" />
          <div
            style={{
              width: 88,
              height: 88,
              borderRadius: '50%',
              background: 'linear-gradient(160deg,#3a4a54,#26333c)',
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0,
            }}
          >
            <span style={{color: 'rgba(255,255,255,0.85)', fontSize: 38, fontWeight: 600}}>C</span>
          </div>
          <div style={{flex: 1, minWidth: 0}}>
            <p
              style={{
                margin: 0,
                fontSize: 36,
                fontWeight: 600,
                color: 'white',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              Cliente
            </p>
            <p style={{margin: 0, fontSize: 26, color: 'rgba(255,255,255,0.5)'}}>online</p>
          </div>
          <Video size={42} color="rgba(255,255,255,0.7)" />
          <Phone size={38} color="rgba(255,255,255,0.7)" style={{marginLeft: 28}} />
          <MoreVertical size={42} color="rgba(255,255,255,0.7)" style={{marginLeft: 28}} />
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
            padding: '40px 30px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
            gap: 18,
          }}
        >
          {visible.map((msg, i) => (
            <Bubble
              key={i}
              msg={msg}
              entranceProgress={i === clampedStep - 1 ? clampedEntrance : 1}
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
          borderRadius: 26,
          borderTopRightRadius: isRight ? 4 : 26,
          borderTopLeftRadius: isRight ? 26 : 4,
          padding: '18px 22px 14px',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          ...entranceStyle,
        }}
      >
        <p
          style={{
            margin: 0,
            fontFamily: msg.mono ? fontMono : fontSans,
            fontSize: msg.mono ? 33 : 35,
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
            gap: 8,
          }}
        >
          <span style={{fontSize: 24, color: 'rgba(255,255,255,0.5)'}}>11:42</span>
          {isRight ? <CheckCheck size={30} color={WA.checkBlue} /> : null}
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
      borderRadius: 26,
      borderTopLeftRadius: 4,
      padding: 30,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 18,
      textAlign: 'center',
    }}
  >
    <div
      style={{
        width: 96,
        height: 96,
        borderRadius: '50%',
        background: 'rgba(52,211,153,0.15)',
        display: 'grid',
        placeItems: 'center',
      }}
    >
      <Check size={52} color="#34d399" />
    </div>
    <p style={{margin: 0, fontSize: 30, color: 'rgba(255,255,255,0.6)'}}>
      Comprovante de transferência
    </p>
    <p style={{margin: 0, fontSize: 52, fontWeight: 700, color: 'white'}}>R$ 350,00</p>
    <p style={{margin: 0, fontSize: 28, fontWeight: 600, color: '#34d399'}}>✓ concluído</p>
    <span style={{marginTop: 4, alignSelf: 'flex-end', fontSize: 24, color: 'rgba(255,255,255,0.5)'}}>
      11:43
    </span>
  </div>
);

const TypingBubble: React.FC<{progress: number}> = ({progress}) => (
  <div style={{display: 'flex', justifyContent: 'flex-start'}}>
    <div
      style={{
        background: WA.received,
        borderRadius: 26,
        borderTopLeftRadius: 4,
        padding: '26px 30px',
        display: 'flex',
        alignItems: 'center',
        gap: 11,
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
              width: 15,
              height: 15,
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
