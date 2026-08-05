import type {ReactNode} from 'react';
import {Zap, Download, MessageCircle} from 'lucide-react';
import {C, fontMono, fontSans} from '../../lib/theme';
import {PrimaryButton, OutlineButton} from './atoms';

type LovablePageUIProps = {
  scrollY?: number;
  /** true nos ~6 frames do clique em "Baixar Extensão" (Y09). */
  downloadPressed?: boolean;
  children: ReactNode;
};

/**
 * Corpo de /app/lovable — PageHeader + banner de download + slot dos cards.
 * Textos copiados literalmente de src/routes/app.lovable.tsx. `scrollY`
 * translada o conteúdo pra cima (scroll simulado); a cena é quem anima.
 */
export const LovablePageUI: React.FC<LovablePageUIProps> = ({
  scrollY = 0,
  downloadPressed = false,
  children,
}) => (
  <div
    style={{
      position: 'absolute',
      inset: 0,
      background: '#050505',
      transform: `translateY(${-scrollY}px)`,
      padding: '36px 80px',
      fontFamily: fontSans,
    }}
  >
    <h1 style={{fontSize: 32, fontWeight: 700, letterSpacing: '-0.02em', color: 'white'}}>
      Créditos Infinitos Lovable
    </h1>
    <p style={{marginTop: 8, fontSize: 15, color: 'rgba(255,255,255,0.5)', maxWidth: 900}}>
      Crie contas com acesso ilimitado à extensão de créditos infinitos da Lovable e venda o
      acesso com links de revenda.
    </p>

    {/* Banner */}
    <div
      className="rounded-3xl border border-white/[0.08] overflow-hidden"
      style={{
        marginTop: 24,
        padding: 36,
        background:
          'radial-gradient(120% 140% at 15% 0%, rgba(255,106,0,0.35) 0%, rgba(5,5,5,0.9) 55%), #0a0705',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontFamily: fontMono,
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: '0.2em',
          textTransform: 'uppercase',
          color: C.accent,
        }}
      >
        <Zap size={14} /> Extensão
      </div>
      <h2 style={{marginTop: 12, fontSize: 30, fontWeight: 700, color: 'white'}}>
        Créditos Infinitos Lovable
      </h2>
      <p style={{marginTop: 8, maxWidth: 560, fontSize: 15, color: 'rgba(255,255,255,0.7)'}}>
        Instale a extensão, entre com a conta gerada abaixo e desbloqueie créditos infinitos
        direto no Lovable.
      </p>
      <div style={{marginTop: 24, display: 'flex', gap: 12}}>
        <PrimaryButton pressed={downloadPressed}>
          <Download size={16} /> Baixar Extensão
        </PrimaryButton>
        <OutlineButton>
          <MessageCircle size={14} /> Conversar WhatsApp
        </OutlineButton>
      </div>
    </div>

    <div style={{marginTop: 24, display: 'flex', flexDirection: 'column', gap: 24}}>
      {children}
    </div>
  </div>
);
