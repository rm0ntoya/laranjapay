import {C, fontSans} from '../../lib/theme';

type KeyboardUIProps = {
  /** Caractere sendo digitado neste frame, ou null. Acende a tecla. */
  activeChar: string | null;
  /** 0-1: 0 = fora da tela (embaixo), 1 = na posição. */
  progress: number;
};

const ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', '@'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', '.', '-', '_'],
];

const KEY_W = 76;
const KEY_H = 68;
const GAP = 10;

/**
 * Teclado de apoio que sobe do rodapé durante a digitação. A tecla
 * correspondente ao caractere do frame acende em laranja. Puro: quem
 * decide activeChar/progress é a cena, a partir do typewriter().
 */
export const KeyboardUI: React.FC<KeyboardUIProps> = ({activeChar, progress}) => {
  const p = Math.min(1, Math.max(0, progress));
  const upper = activeChar ? activeChar.toUpperCase() : null;

  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        bottom: 40,
        transform: `translateX(-50%) translateY(${(1 - p) * 320}px)`,
        opacity: p,
        display: 'flex',
        flexDirection: 'column',
        gap: GAP,
        padding: 22,
        borderRadius: 24,
        background: 'rgba(10,7,5,0.92)',
        border: '1px solid rgba(255,255,255,0.08)',
        boxShadow: '0 40px 120px -30px rgba(0,0,0,0.9)',
        fontFamily: fontSans,
      }}
    >
      {ROWS.map((row, ri) => (
        <div key={ri} style={{display: 'flex', gap: GAP, justifyContent: 'center'}}>
          {row.map((k) => {
            const active = upper === k;
            return (
              <div
                key={k}
                style={{
                  width: KEY_W,
                  height: KEY_H,
                  borderRadius: 12,
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 22,
                  fontWeight: 500,
                  color: active ? '#050505' : 'rgba(255,255,255,0.6)',
                  background: active ? C.brand : 'rgba(255,255,255,0.06)',
                  boxShadow: active ? `0 0 28px ${C.brand}` : 'none',
                  transform: `translateY(${active ? 3 : 0}px)`,
                  border: '1px solid rgba(255,255,255,0.06)',
                }}
              >
                {k}
              </div>
            );
          })}
        </div>
      ))}
      <div style={{display: 'flex', justifyContent: 'center'}}>
        <div
          style={{
            width: KEY_W * 5,
            height: KEY_H,
            borderRadius: 12,
            background: upper === ' ' ? C.brand : 'rgba(255,255,255,0.06)',
            boxShadow: upper === ' ' ? `0 0 28px ${C.brand}` : 'none',
            border: '1px solid rgba(255,255,255,0.06)',
          }}
        />
      </div>
    </div>
  );
};
