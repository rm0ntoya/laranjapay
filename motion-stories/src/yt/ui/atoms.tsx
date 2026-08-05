import type {PropsWithChildren, ReactNode} from 'react';
import {C, fontMono, fontSans} from '../../lib/theme';

/**
 * Átomos de UI que espelham os componentes reais de /app/lovable. Puros:
 * nenhum hook do Remotion. Estados (foco, hover, disabled) chegam por prop
 * porque quem anima é a cena.
 */

export const GlassCard: React.FC<PropsWithChildren<{width?: number}>> = ({
  width,
  children,
}) => (
  <div
    className="rounded-3xl border border-white/[0.08] p-7"
    style={{
      width,
      fontFamily: fontSans,
      background: 'rgba(255,255,255,0.02)',
      backdropFilter: 'blur(20px)',
      boxShadow: '0 60px 160px -40px rgba(255,106,0,0.25)',
    }}
  >
    {children}
  </div>
);

export const SectionLabel: React.FC<PropsWithChildren> = ({children}) => (
  <span
    className="uppercase"
    style={{
      fontFamily: fontMono,
      fontSize: 12,
      fontWeight: 600,
      letterSpacing: '0.2em',
      color: 'rgba(255,255,255,0.85)',
    }}
  >
    {children}
  </span>
);

export const FieldLabel: React.FC<PropsWithChildren> = ({children}) => (
  <span
    className="mb-1.5 block uppercase"
    style={{
      fontFamily: fontMono,
      fontSize: 11,
      letterSpacing: '0.1em',
      color: 'rgba(255,255,255,0.5)',
    }}
  >
    {children}
  </span>
);

type FieldProps = {
  label: ReactNode;
  value: string;
  placeholder: string;
  focused?: boolean;
  caret?: ReactNode;
  width?: number;
};

export const Field: React.FC<FieldProps> = ({
  label,
  value,
  placeholder,
  focused = false,
  caret,
  width,
}) => (
  <label className="block" style={{width}}>
    <FieldLabel>{label}</FieldLabel>
    <div
      className="rounded-xl px-4"
      style={{
        height: 44,
        display: 'flex',
        alignItems: 'center',
        fontFamily: fontSans,
        fontSize: 15,
        background: 'rgba(0,0,0,0.3)',
        border: `1px solid ${focused ? C.brand : 'rgba(255,255,255,0.1)'}`,
        boxShadow: focused ? `0 0 0 4px rgba(255,106,0,0.15)` : 'none',
        color: value ? 'white' : 'rgba(255,255,255,0.3)',
      }}
    >
      {value || placeholder}
      {caret}
    </div>
  </label>
);

type SelectFieldProps = {
  label: ReactNode;
  value: string;
  open?: boolean;
  options?: string[];
  hoveredOption?: string | null;
  width?: number;
};

export const SelectField: React.FC<SelectFieldProps> = ({
  label,
  value,
  open = false,
  options = [],
  hoveredOption = null,
  width,
}) => (
  <label className="block" style={{width, position: 'relative'}}>
    <FieldLabel>{label}</FieldLabel>
    <div
      className="rounded-xl px-4"
      style={{
        height: 44,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        fontFamily: fontSans,
        fontSize: 15,
        background: 'rgba(0,0,0,0.3)',
        border: `1px solid ${open ? C.brand : 'rgba(255,255,255,0.1)'}`,
        color: 'white',
      }}
    >
      {value}
      <span style={{color: 'rgba(255,255,255,0.35)'}}>▾</span>
    </div>
    {open ? (
      <div
        className="rounded-xl border border-white/[0.1] overflow-hidden"
        style={{
          position: 'absolute',
          top: 74,
          left: 0,
          width: '100%',
          background: '#0d0906',
          boxShadow: '0 30px 80px -20px rgba(0,0,0,0.9)',
          zIndex: 20,
        }}
      >
        {options.map((opt) => (
          <div
            key={opt}
            style={{
              padding: '10px 16px',
              fontFamily: fontSans,
              fontSize: 15,
              color: opt === hoveredOption ? 'white' : 'rgba(255,255,255,0.6)',
              background:
                opt === hoveredOption ? 'rgba(255,106,0,0.15)' : 'transparent',
            }}
          >
            {opt}
          </div>
        ))}
      </div>
    ) : null}
  </label>
);

type ButtonProps = PropsWithChildren<{
  disabled?: boolean;
  pressed?: boolean;
  width?: number;
}>;

export const PrimaryButton: React.FC<ButtonProps> = ({
  disabled = false,
  pressed = false,
  width,
  children,
}) => (
  <div
    style={{
      height: 44,
      width,
      padding: '0 20px',
      borderRadius: 12,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      fontFamily: fontSans,
      fontSize: 15,
      fontWeight: 600,
      color: disabled ? 'rgba(255,255,255,0.35)' : '#050505',
      background: disabled
        ? 'rgba(255,255,255,0.08)'
        : `linear-gradient(90deg, ${C.brand} 0%, #FF8A1F 100%)`,
      boxShadow: disabled ? 'none' : '0 0 30px rgba(255,106,0,0.35)',
      transform: `scale(${pressed ? 0.97 : 1})`,
    }}
  >
    {children}
  </div>
);

export const OutlineButton: React.FC<ButtonProps> = ({
  disabled = false,
  pressed = false,
  children,
}) => (
  <div
    style={{
      height: 34,
      padding: '0 12px',
      borderRadius: 10,
      display: 'inline-flex',
      alignItems: 'center',
      gap: 6,
      fontFamily: fontSans,
      fontSize: 13,
      color: disabled ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.8)',
      border: '1px solid rgba(255,255,255,0.12)',
      background: 'rgba(255,255,255,0.04)',
      transform: `scale(${pressed ? 0.96 : 1})`,
    }}
  >
    {children}
  </div>
);

export const Chip: React.FC<PropsWithChildren<{tone?: 'neutral' | 'brand' | 'ok'}>> = ({
  tone = 'neutral',
  children,
}) => {
  const color =
    tone === 'ok' ? C.ok : tone === 'brand' ? C.accent : 'rgba(255,255,255,0.5)';
  return (
    <span
      className="rounded-full uppercase"
      style={{
        fontFamily: fontMono,
        fontSize: 10,
        letterSpacing: '0.08em',
        padding: '3px 8px',
        color,
        background: `color-mix(in srgb, ${color} 15%, transparent)`,
      }}
    >
      {children}
    </span>
  );
};

export const Divider: React.FC = () => (
  <div style={{height: 1, background: 'rgba(255,255,255,0.06)', margin: '20px 0'}} />
);
