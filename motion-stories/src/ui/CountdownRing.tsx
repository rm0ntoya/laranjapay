import {C, fontMono, fontSans} from '../lib/theme';
import {formatClock} from '../lib/format';

type CountdownRingProps = {
  secondsLeft: number;
  totalSeconds: number;
  size?: number;
};

/**
 * Anel de contagem regressiva da chave Pix temporária, portado visualmente de
 * `CountdownRing` em src/routes/app.receber.tsx (linha ~344). Componente puro:
 * sem estado interno, sem `useCurrentFrame` — toda a geometria do traço é
 * derivada de `secondsLeft`/`totalSeconds` recebidos via props. Muda de cor
 * nos últimos 60s (âmbar) e ao expirar (vermelho), mesma regra da tela real.
 */
export const CountdownRing: React.FC<CountdownRingProps> = ({
  secondsLeft,
  totalSeconds,
  size = 132,
}) => {
  const strokeWidth = 9;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress =
    totalSeconds > 0 ? Math.min(1, Math.max(0, secondsLeft / totalSeconds)) : 0;
  const expired = secondsLeft <= 0;
  const urgent = !expired && secondsLeft <= 60;
  const ringColor = expired ? '#f87171' : urgent ? C.warn : C.brand;
  const dashOffset = circumference * (1 - progress);

  return (
    <div style={{position: 'relative', flexShrink: 0, width: size, height: size}}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{transform: 'rotate(-90deg)'}}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={ringColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 2,
        }}
      >
        <span
          style={{
            fontFamily: fontSans,
            fontSize: size * 0.19,
            fontWeight: 600,
            fontVariantNumeric: 'tabular-nums',
            color: 'white',
            letterSpacing: '-0.01em',
          }}
        >
          {formatClock(secondsLeft)}
        </span>
        <span
          style={{
            fontFamily: fontMono,
            fontSize: size * 0.07,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.4)',
          }}
        >
          Expira em
        </span>
      </div>
    </div>
  );
};
