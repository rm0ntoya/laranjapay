import {interpolate} from 'remotion';
import {ArrowDownLeft, Zap} from 'lucide-react';
import {C, fontMono, fontSans} from '../lib/theme';

type ToastProps = {
  title: string;
  value: string;
  icon: 'pix' | 'zap';
  progress: number;
  highlight?: boolean;
};

/**
 * Card de notificação estilo toast de desktop. `progress` (0-1) já vem
 * animado pela cena chamadora e dirige a entrada: translateX 80->0,
 * scale 0.92->1, opacity 0->1. Sem hooks/frame aqui.
 */
export const Toast: React.FC<ToastProps> = ({
  title,
  value,
  icon,
  progress,
  highlight = false,
}) => {
  const p = Math.min(1, Math.max(0, progress));
  const translateX = interpolate(p, [0, 1], [80, 0]);
  const scale = interpolate(p, [0, 1], [0.92, 1]);
  const opacity = interpolate(p, [0, 1], [0, 1]);

  const Icon = icon === 'pix' ? ArrowDownLeft : Zap;
  const iconColor = icon === 'pix' ? C.ok : C.brand;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: '16px 20px',
        borderRadius: 20,
        background: 'rgba(13,9,6,0.95)',
        border: highlight
          ? `1px solid ${C.brand}`
          : '1px solid rgba(255,255,255,0.1)',
        boxShadow: highlight
          ? `0 0 0 1px rgba(255,106,0,0.25), 0 20px 50px -15px rgba(255,106,0,0.4), 0 20px 50px -20px rgba(0,0,0,0.7)`
          : '0 20px 50px -20px rgba(0,0,0,0.7)',
        transform: `translateX(${translateX}px) scale(${scale})`,
        opacity,
        minWidth: 280,
      }}
    >
      <div
        style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          background: 'rgba(255,255,255,0.06)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <Icon size={20} color={iconColor} strokeWidth={2.25} />
      </div>
      <div style={{display: 'flex', flexDirection: 'column', gap: 4}}>
        <span
          style={{
            fontFamily: fontMono,
            fontSize: 11,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.45)',
          }}
        >
          {title}
        </span>
        <span
          style={{
            fontFamily: fontSans,
            fontSize: 18,
            fontWeight: 600,
            fontVariantNumeric: 'tabular-nums',
            color: 'white',
          }}
        >
          {value}
        </span>
      </div>
    </div>
  );
};
