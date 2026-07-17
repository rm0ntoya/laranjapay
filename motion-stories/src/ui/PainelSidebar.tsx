import {
  Home,
  ArrowDownLeft,
  Zap,
  Receipt,
  Settings,
} from 'lucide-react';
import {C, fontMono} from '../lib/theme';

type PainelSidebarProps = {
  active: 'dashboard' | 'saque' | 'receber';
  hoverSaque?: boolean;
};

type NavItem = {
  key: 'dashboard' | 'receber' | 'saque' | 'extrato' | 'config';
  label: string;
  icon: typeof Home;
};

const NAV: NavItem[] = [
  {key: 'dashboard', label: 'Dashboard', icon: Home},
  {key: 'receber', label: 'Receber', icon: ArrowDownLeft},
  {key: 'saque', label: 'Saque Automático', icon: Zap},
  {key: 'extrato', label: 'Extrato', icon: Receipt},
  {key: 'config', label: 'Configurações', icon: Settings},
];

/**
 * Sidebar escura do painel LaranjaPay, portada visualmente de
 * siteclonaddo/src/components/painel/PainelShell.tsx. Componente puro:
 * sem estado interno, sem animação própria — controlado 100% por props.
 */
export const PainelSidebar: React.FC<PainelSidebarProps> = ({
  active,
  hoverSaque = false,
}) => {
  return (
    <div
      style={{
        width: 240,
        flexShrink: 0,
        height: 1000,
        background: '#0a0705',
        borderRight: '1px solid rgba(255,255,255,0.06)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Logo */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '22px 20px',
        }}
      >
        <div
          style={{
            width: 32,
            height: 32,
            borderRadius: 8,
            background: `linear-gradient(180deg, ${C.accent} 0%, ${C.brand} 55%, #e85d00 100%)`,
          }}
        />
        <span
          style={{
            fontSize: 15,
            fontWeight: 500,
            letterSpacing: '-0.01em',
            color: 'white',
          }}
        >
          LaranjaPay
        </span>
      </div>

      {/* Menu */}
      <nav style={{flex: 1, padding: '8px 12px', display: 'flex', flexDirection: 'column', gap: 4}}>
        {NAV.map((item) => {
          const isActive = item.key === active;
          const isHoverSaque = item.key === 'saque' && hoverSaque && !isActive;
          const Icon = item.icon;
          const lit = isActive || isHoverSaque;

          return (
            <div
              key={item.key}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                borderRadius: 12,
                padding: '10px 12px',
                background: lit ? 'rgba(255,255,255,0.06)' : 'transparent',
              }}
            >
              <Icon
                size={18}
                strokeWidth={2}
                color={lit ? C.accent : 'rgba(255,255,255,0.45)'}
              />
              <span
                style={{
                  fontSize: 13.5,
                  fontWeight: 500,
                  color: lit ? 'white' : 'rgba(255,255,255,0.55)',
                }}
              >
                {item.label}
              </span>
            </div>
          );
        })}
      </nav>

      {/* Rodapé */}
      <div
        style={{
          borderTop: '1px solid rgba(255,255,255,0.06)',
          padding: 12,
        }}
      >
        <span
          style={{
            fontFamily: fontMono,
            fontSize: 10,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.3)',
          }}
        >
          v2.4
        </span>
      </div>
    </div>
  );
};
