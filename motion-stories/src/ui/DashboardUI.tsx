import type {ReactNode} from 'react';
import {ArrowDownLeft, ArrowUpRight, Clock, Percent} from 'lucide-react';
import {C, fontMono, fontSans} from '../lib/theme';
import {formatBRL} from '../lib/format';
import {RollingNumber} from '../components/RollingNumber';

type DashboardUIProps = {
  saldo: number;
  toasts?: ReactNode;
};

type ExtratoLinha = {
  nome: string;
  descricao: string;
  valor: number;
  tipo: 'in' | 'out';
};

const EXTRATO: ExtratoLinha[] = [
  {nome: 'Marina Alves', descricao: 'Pedido #2201', valor: 189.9, tipo: 'in'},
  {nome: 'Pedro Souza', descricao: 'Assinatura Pro', valor: 59.9, tipo: 'in'},
  {nome: 'Saque automático', descricao: 'Conta pessoal', valor: 800.0, tipo: 'out'},
  {nome: 'Beatriz Lima', descricao: 'Rifa #08', valor: 129.0, tipo: 'in'},
];

const StatCard: React.FC<{
  icon: typeof Clock;
  label: string;
  value: string;
}> = ({icon: Icon, label, value}) => (
  <div
    style={{
      flex: 1,
      borderRadius: 14,
      border: '1px solid rgba(255,255,255,0.08)',
      background: 'rgba(0,0,0,0.3)',
      padding: '14px 18px',
    }}
  >
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        fontFamily: fontMono,
        fontSize: 10,
        letterSpacing: '0.1em',
        textTransform: 'uppercase',
        color: 'rgba(255,255,255,0.4)',
      }}
    >
      <Icon size={12} />
      {label}
    </div>
    <div
      style={{
        marginTop: 4,
        fontFamily: fontSans,
        fontSize: 17,
        fontWeight: 600,
        color: 'white',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      {value}
    </div>
  </div>
);

/**
 * Dashboard do painel LaranjaPay, portado visualmente de
 * siteclonaddo/src/pages/ReceberPage.tsx (estilo dos stat-cards) e
 * PainelShell.tsx (paleta/tipografia). Componente puro: sem estado interno,
 * sem animação própria.
 */
export const DashboardUI: React.FC<DashboardUIProps> = ({saldo, toasts}) => {
  return (
    <div
      style={{
        position: 'relative',
        flex: 1,
        height: 1000,
        background: C.bg,
        padding: '28px 36px',
        display: 'flex',
        flexDirection: 'column',
        gap: 22,
        fontFamily: fontSans,
      }}
    >
      {/* Header */}
      <div>
        <p
          style={{
            fontFamily: fontMono,
            fontSize: 10,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.4)',
          }}
        >
          Painel
        </p>
        <h1
          style={{
            marginTop: 4,
            fontSize: 26,
            fontWeight: 500,
            letterSpacing: '-0.01em',
            color: 'white',
          }}
        >
          Visão geral
        </h1>
      </div>

      {/* Card de saldo */}
      <div
        style={{
          borderRadius: 20,
          border: '1px solid rgba(255,255,255,0.08)',
          background: 'rgba(0,0,0,0.4)',
          padding: '24px 28px',
        }}
      >
        <p
          style={{
            fontFamily: fontMono,
            fontSize: 11,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.4)',
          }}
        >
          Saldo disponível
        </p>
        <div style={{marginTop: 8}}>
          <RollingNumber value={saldo} fontSize={44} />
        </div>
      </div>

      {/* Stat cards */}
      <div style={{display: 'flex', gap: 14}}>
        <StatCard icon={ArrowDownLeft} label="Hoje" value={formatBRL(1284.5)} />
        <StatCard icon={Clock} label="Pendentes" value="5" />
        <StatCard icon={Percent} label="Taxa média" value="1,9%" />
      </div>

      {/* Extrato */}
      <div
        style={{
          borderRadius: 20,
          border: '1px solid rgba(255,255,255,0.08)',
          background: 'rgba(0,0,0,0.3)',
          padding: '8px 4px',
          flex: 1,
        }}
      >
        <p
          style={{
            padding: '10px 20px 6px',
            fontFamily: fontMono,
            fontSize: 10,
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.4)',
          }}
        >
          Extrato recente
        </p>
        {EXTRATO.map((linha, i) => {
          const Icon = linha.tipo === 'in' ? ArrowDownLeft : ArrowUpRight;
          const color = linha.tipo === 'in' ? C.ok : 'rgba(255,255,255,0.6)';
          const sign = linha.tipo === 'in' ? '+' : '-';
          return (
            <div
              key={i}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                padding: '12px 20px',
                borderTop: '1px solid rgba(255,255,255,0.05)',
              }}
            >
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  background: 'rgba(255,255,255,0.06)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Icon size={16} color={color} />
              </div>
              <div style={{flex: 1}}>
                <div style={{fontSize: 14, fontWeight: 500, color: 'white'}}>
                  {linha.nome}
                </div>
                <div style={{fontSize: 12, color: 'rgba(255,255,255,0.45)'}}>
                  {linha.descricao}
                </div>
              </div>
              <div
                style={{
                  fontSize: 14,
                  fontWeight: 600,
                  fontVariantNumeric: 'tabular-nums',
                  color: linha.tipo === 'in' ? C.ok : 'white',
                }}
              >
                {sign}
                {formatBRL(linha.valor)}
              </div>
            </div>
          );
        })}
      </div>

      {toasts ? (
        <div style={{position: 'absolute', top: 20, right: 20}}>{toasts}</div>
      ) : null}
    </div>
  );
};
