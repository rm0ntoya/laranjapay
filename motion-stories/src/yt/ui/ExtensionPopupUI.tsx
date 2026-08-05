import type {ReactNode} from 'react';
import {Zap, Check} from 'lucide-react';
import {C, fontMono, fontSans} from '../../lib/theme';
import {Field, PrimaryButton} from './atoms';

type ExtensionPopupUIProps = {
  email: string;
  senhaMascarada: string;
  focusField: 'none' | 'email' | 'senha';
  caret?: ReactNode;
  pressed?: boolean;
  spinner?: boolean;
  connected?: boolean;
  /** 0-1: escala/opacidade de entrada do popup. */
  progress: number;
};

/**
 * Popup de extensão do Chrome, estilizado (não é pixel-fiel à extensão
 * real — decisão registrada no spec). Ancorado pela cena logo abaixo da
 * toolbar do BrowserChrome.
 */
export const ExtensionPopupUI: React.FC<ExtensionPopupUIProps> = ({
  email,
  senhaMascarada,
  focusField,
  caret,
  pressed = false,
  spinner = false,
  connected = false,
  progress,
}) => {
  const p = Math.min(1, Math.max(0, progress));
  return (
    <div
      className="rounded-2xl border border-white/[0.1]"
      style={{
        width: 380,
        padding: 22,
        background: '#0d0906',
        fontFamily: fontSans,
        transformOrigin: 'top right',
        transform: `scale(${0.9 + p * 0.1})`,
        opacity: p,
        boxShadow: '0 40px 120px -30px rgba(0,0,0,0.9), 0 0 60px -20px rgba(255,106,0,0.4)',
      }}
    >
      <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
        <Zap size={16} style={{color: C.accent}} />
        <span
          style={{
            fontFamily: fontMono,
            fontSize: 11,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.8)',
          }}
        >
          Créditos Infinitos
        </span>
      </div>

      {connected ? (
        <div style={{marginTop: 22, display: 'flex', alignItems: 'center', gap: 10}}>
          <span
            style={{
              width: 34,
              height: 34,
              borderRadius: '50%',
              display: 'grid',
              placeItems: 'center',
              background: 'rgba(52,211,153,0.15)',
            }}
          >
            <Check size={18} style={{color: C.ok}} />
          </span>
          <div>
            <p style={{fontSize: 15, fontWeight: 600, color: 'white'}}>Conectado</p>
            <p style={{fontSize: 13, color: 'rgba(255,255,255,0.5)'}}>{email}</p>
          </div>
        </div>
      ) : (
        <div style={{marginTop: 18, display: 'flex', flexDirection: 'column', gap: 12}}>
          <Field
            label="E-mail"
            value={email}
            placeholder="cliente@exemplo.com"
            focused={focusField === 'email'}
            caret={focusField === 'email' ? caret : null}
          />
          <Field
            label="Senha"
            value={senhaMascarada}
            placeholder="••••••••"
            focused={focusField === 'senha'}
            caret={focusField === 'senha' ? caret : null}
          />
          <PrimaryButton pressed={pressed} disabled={false}>
            {spinner ? (
              <span
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: '50%',
                  border: '2px solid rgba(5,5,5,0.35)',
                  borderTopColor: '#050505',
                }}
              />
            ) : null}
            Entrar
          </PrimaryButton>
        </div>
      )}
    </div>
  );
};
