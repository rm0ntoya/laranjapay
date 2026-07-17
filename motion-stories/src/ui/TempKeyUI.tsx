import {KeyRound, Wallet as WalletIcon, Clock, Copy, CheckCircle2, QrCode} from 'lucide-react';
import {interpolate} from 'remotion';
import {C, fontMono, fontSans} from '../lib/theme';
import {CountdownRing} from './CountdownRing';

export type TempKeyUIState = 'empty' | 'loading' | 'active';

type TempKeyUIProps = {
  state: TempKeyUIState;
  keyText: string;
  keyRevealProgress: number;
  secondsLeft: number;
  copied: boolean;
  copiedProgress: number;
};

const cardShell: React.CSSProperties = {
  borderRadius: 28,
  border: '1px solid rgba(255,255,255,0.08)',
  background: 'rgba(0,0,0,0.4)',
  padding: 40,
};

const InfoRow: React.FC<{icon: typeof KeyRound; text: string}> = ({icon: Icon, text}) => (
  <div style={{display: 'flex', alignItems: 'flex-start', gap: 14}}>
    <span
      style={{
        marginTop: 2,
        display: 'grid',
        placeItems: 'center',
        flexShrink: 0,
        width: 32,
        height: 32,
        borderRadius: 10,
        background: 'rgba(255,106,0,0.15)',
        color: C.brand,
      }}
    >
      <Icon size={16} />
    </span>
    <p style={{margin: 0, fontSize: 15, lineHeight: 1.5, color: 'rgba(255,255,255,0.55)'}}>
      {text}
    </p>
  </div>
);

/**
 * Tela "Chave temporária" do painel LaranjaPay, portada visualmente de
 * `ChaveTemporariaPanel`/`ChaveTemporariaInfo` em src/routes/app.receber.tsx
 * (linhas ~408-560), com o cabeçalho da página portado de
 * siteclonaddo/src/pages/ReceberPage.tsx. Componente puro: sem estado
 * interno, sem handlers, sem `useCurrentFrame` — cada estado (`empty`,
 * `loading`, `active`) e cada progresso de revelação/cópia é controlado
 * 100% pela cena que a invoca.
 */
export const TempKeyUI: React.FC<TempKeyUIProps> = ({
  state,
  keyText,
  keyRevealProgress,
  secondsLeft,
  copied,
  copiedProgress,
}) => {
  const revealedChars = Math.round(keyText.length * Math.min(1, Math.max(0, keyRevealProgress)));
  const revealedKey = keyText.slice(0, revealedChars);
  const copyPopScale = interpolate(copiedProgress, [0, 0.5, 1], [1, 1.16, 1]);

  return (
    <div
      style={{
        width: 1080,
        height: 1920,
        boxSizing: 'border-box',
        background: C.bg,
        padding: '96px 64px',
        display: 'flex',
        flexDirection: 'column',
        gap: 40,
        fontFamily: fontSans,
      }}
    >
      {/* Header */}
      <div>
        <p
          style={{
            margin: 0,
            fontFamily: fontMono,
            fontSize: 15,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.4)',
          }}
        >
          Receber via PIX
        </p>
        <h2
          style={{
            margin: '10px 0 0',
            fontSize: 44,
            fontWeight: 500,
            letterSpacing: '-0.01em',
            color: 'white',
          }}
        >
          Chave temporária
        </h2>
      </div>

      {/* Tabs */}
      <div
        style={{
          display: 'flex',
          gap: 6,
          padding: 6,
          borderRadius: 16,
          border: '1px solid rgba(255,255,255,0.08)',
          background: 'rgba(255,255,255,0.03)',
          width: 'fit-content',
        }}
      >
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            borderRadius: 11,
            padding: '12px 22px',
            fontSize: 16,
            fontWeight: 500,
            color: 'rgba(255,255,255,0.45)',
          }}
        >
          <QrCode size={18} /> Cobrança
        </span>
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            borderRadius: 11,
            padding: '12px 22px',
            fontSize: 16,
            fontWeight: 600,
            color: 'white',
            background: 'rgba(255,106,0,0.16)',
          }}
        >
          <KeyRound size={18} /> Chave temporária
        </span>
      </div>

      {/* Body */}
      {state === 'empty' ? (
        <div style={{display: 'flex', flexDirection: 'column', gap: 28}}>
          <div style={{...cardShell, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 18}}>
            <span
              style={{
                display: 'grid',
                placeItems: 'center',
                width: 72,
                height: 72,
                borderRadius: 20,
                background: 'rgba(255,106,0,0.15)',
                color: C.brand,
              }}
            >
              <KeyRound size={32} />
            </span>
            <h3 style={{margin: 0, fontSize: 26, fontWeight: 600, color: 'white'}}>
              Nenhuma chave temporária ativa
            </h3>
            <p style={{margin: 0, maxWidth: 560, fontSize: 16, lineHeight: 1.6, color: 'rgba(255,255,255,0.5)'}}>
              Gere uma chave Pix aleatória, válida por 20 minutos, para receber pagamentos
              avulsos sem definir um valor.
            </p>
            <span
              style={{
                marginTop: 8,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 10,
                height: 60,
                padding: '0 32px',
                borderRadius: 16,
                fontSize: 17,
                fontWeight: 600,
                color: 'white',
                background: `linear-gradient(180deg, ${C.accent} 0%, ${C.brand} 60%, #e85d00 100%)`,
              }}
            >
              <KeyRound size={18} /> Gerar chave temporária
            </span>
          </div>

          <div style={{...cardShell, padding: 32, display: 'flex', flexDirection: 'column', gap: 20}}>
            <p style={{margin: 0, fontSize: 17, fontWeight: 600, color: 'white'}}>Como funciona</p>
            <InfoRow icon={KeyRound} text="Gera uma chave Pix aleatória (EVP), válida por 20 minutos." />
            <InfoRow icon={WalletIcon} text="Aceita qualquer valor recebido — ideal para vendas avulsas sem valor fixo." />
            <InfoRow icon={Clock} text="Expira sozinha ao final do prazo, ou encerre manualmente a qualquer momento." />
          </div>
        </div>
      ) : null}

      {state === 'loading' ? (
        <div style={{...cardShell, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20, padding: 64}}>
          <svg width={56} height={56} viewBox="0 0 56 56">
            <circle cx={28} cy={28} r={22} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth={6} />
            <path
              d="M 28 6 A 22 22 0 0 1 50 28"
              fill="none"
              stroke={C.brand}
              strokeWidth={6}
              strokeLinecap="round"
            />
          </svg>
          <p style={{margin: 0, fontSize: 17, color: 'rgba(255,255,255,0.55)'}}>Gerando chave…</p>
        </div>
      ) : null}

      {state === 'active' ? (
        <div style={{...cardShell, display: 'flex', flexDirection: 'column', gap: 28}}>
          <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16}}>
            <div style={{display: 'flex', alignItems: 'center', gap: 14}}>
              <span
                style={{
                  display: 'grid',
                  placeItems: 'center',
                  width: 48,
                  height: 48,
                  borderRadius: 14,
                  background: 'rgba(255,106,0,0.15)',
                  color: C.brand,
                }}
              >
                <KeyRound size={22} />
              </span>
              <div>
                <p style={{margin: 0, fontSize: 18, fontWeight: 600, color: 'white'}}>
                  Chave temporária ativa
                </p>
                <p style={{margin: '2px 0 0', fontSize: 14, color: 'rgba(255,255,255,0.45)'}}>
                  Aguardando pagamento
                </p>
              </div>
            </div>
            <CountdownRing secondsLeft={secondsLeft} totalSeconds={1200} />
          </div>

          <div>
            <p style={{margin: '0 0 10px', fontSize: 16, fontWeight: 500, color: 'white'}}>Chave Pix</p>
            <div style={{display: 'flex', alignItems: 'stretch', gap: 12}}>
              <p
                style={{
                  margin: 0,
                  flex: 1,
                  minWidth: 0,
                  wordBreak: 'break-all',
                  borderRadius: 16,
                  border: '1px solid rgba(255,255,255,0.08)',
                  background: 'rgba(255,255,255,0.03)',
                  padding: '18px 20px',
                  fontFamily: fontMono,
                  fontSize: 17,
                  letterSpacing: '0.02em',
                  color: 'white',
                }}
              >
                {revealedKey}
              </p>
              <span
                style={{
                  flexShrink: 0,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '0 26px',
                  borderRadius: 16,
                  fontSize: 16,
                  fontWeight: 600,
                  color: copied ? '#052e1b' : 'white',
                  background: copied ? C.ok : C.brand,
                  transform: `scale(${copied ? copyPopScale : 1})`,
                }}
              >
                {copied ? <CheckCircle2 size={18} /> : <Copy size={18} />}
                {copied ? 'Copiado!' : 'Copiar'}
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
