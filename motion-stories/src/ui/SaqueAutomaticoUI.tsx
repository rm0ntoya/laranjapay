import {interpolate, interpolateColors} from 'remotion';
import {Zap, KeyRound, UserRound, Info, Check} from 'lucide-react';
import {staticFile} from 'remotion';
import {C, fontMono, fontSans} from '../lib/theme';
import {Caret} from '../components/Caret';

type SaqueAutomaticoUIProps = {
  toggleOn: boolean;
  toggleProgress: number;
  gatilhoText: string;
  chaveText: string;
  focusField: 'none' | 'gatilho' | 'chave';
  saved: boolean;
  savedProgress: number;
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  marginBottom: 6,
  fontFamily: fontMono,
  fontSize: 11,
  letterSpacing: '0.1em',
  textTransform: 'uppercase',
  color: 'rgba(255,255,255,0.4)',
};

const inputBase = (focused: boolean): React.CSSProperties => ({
  height: 44,
  width: '100%',
  boxSizing: 'border-box',
  borderRadius: 12,
  border: `1px solid ${focused ? 'rgba(255,106,0,0.5)' : 'rgba(255,255,255,0.08)'}`,
  background: 'rgba(255,255,255,0.03)',
  padding: '0 16px',
  fontSize: 14,
  color: 'white',
  fontFamily: fontSans,
  display: 'flex',
  alignItems: 'center',
});

/**
 * Tela "Saque automático" do painel LaranjaPay, portada visualmente de
 * siteclonaddo/src/pages/SaqueAutomaticoPage.tsx. Componente puro: sem
 * estado interno, sem handlers, sem animação própria — toda transição
 * (toggle, foco, salvo) é derivada de props numéricas calculadas pela cena
 * que a controla.
 */
export const SaqueAutomaticoUI: React.FC<SaqueAutomaticoUIProps> = ({
  toggleOn,
  toggleProgress,
  gatilhoText,
  chaveText,
  focusField,
  saved,
  savedProgress,
}) => {
  const knobLeft = interpolate(toggleProgress, [0, 1], [2, 22]);
  const trackColor = interpolateColors(
    toggleProgress,
    [0, 1],
    ['rgba(255,255,255,0.12)', C.brand]
  );
  const badgeScale = interpolate(toggleProgress, [0, 0.5, 1], [1, 1.12, 1]);
  const savePopScale = interpolate(savedProgress, [0, 0.5, 1], [1, 1.15, 1]);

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
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div>
          <p
            style={{
              fontFamily: fontMono,
              fontSize: 11,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              color: 'rgba(255,255,255,0.4)',
            }}
          >
            Configuração
          </p>
          <h2
            style={{
              marginTop: 6,
              fontSize: 26,
              fontWeight: 500,
              letterSpacing: '-0.01em',
              color: 'white',
            }}
          >
            Saque automático
          </h2>
        </div>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            borderRadius: 999,
            padding: '6px 14px',
            fontSize: 12,
            fontWeight: 600,
            background: toggleOn ? 'rgba(52,211,153,0.15)' : 'rgba(255,255,255,0.06)',
            color: toggleOn ? C.ok : 'rgba(255,255,255,0.45)',
            transform: `scale(${badgeScale})`,
          }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: toggleOn ? C.ok : 'rgba(255,255,255,0.4)',
            }}
          />
          {toggleOn ? 'Ativo' : 'Inativo'}
        </span>
      </div>

      {/* Banner */}
      <div
        style={{
          position: 'relative',
          overflow: 'hidden',
          borderRadius: 24,
          border: '1px solid rgba(255,255,255,0.08)',
          height: 180,
        }}
      >
        <img
          src={staticFile('saque-banner.png')}
          alt=""
          style={{
            width: '100%',
            height: 180,
            objectFit: 'cover',
            display: 'block',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `linear-gradient(to right, ${C.bg} 0%, rgba(5,5,5,0.55) 45%, transparent 100%)`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: 6,
            padding: '0 28px',
            maxWidth: 420,
          }}
        >
          <p
            style={{
              fontFamily: fontMono,
              fontSize: 11,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              color: C.accent,
            }}
          >
            Zero esforço
          </p>
          <h3
            style={{
              fontSize: 20,
              fontWeight: 500,
              letterSpacing: '-0.01em',
              color: 'white',
            }}
          >
            Não deixe dinheiro parado
          </h3>
          <p
            style={{
              fontSize: 13,
              lineHeight: 1.5,
              color: 'rgba(255,255,255,0.6)',
            }}
          >
            Assim que o saldo bater o gatilho, a gente varre tudo pra sua chave PIX — sem
            você precisar lembrar.
          </p>
        </div>
      </div>

      {/* Cards */}
      <div style={{display: 'flex', gap: 22, flex: 1}}>
        {/* Regra de saque */}
        <section
          style={{
            flex: 1.15,
            borderRadius: 24,
            border: '1px solid rgba(255,255,255,0.08)',
            background: 'rgba(0,0,0,0.4)',
            padding: 24,
          }}
        >
          <div style={{display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20}}>
            <Zap size={16} color={C.accent} />
            <h3 style={{fontSize: 14, fontWeight: 600, color: 'white', margin: 0}}>
              Regra de saque
            </h3>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              borderRadius: 12,
              border: '1px solid rgba(255,255,255,0.08)',
              background: 'rgba(255,255,255,0.02)',
              padding: '14px 16px',
            }}
          >
            <span>
              <span style={{display: 'block', fontSize: 14, fontWeight: 500, color: 'rgba(255,255,255,0.85)'}}>
                Saque por limite
              </span>
              <span style={{display: 'block', fontSize: 12, color: 'rgba(255,255,255,0.45)'}}>
                Quando saldo ≥ gatilho, dispara o saque
              </span>
            </span>
            <span
              style={{
                position: 'relative',
                height: 24,
                width: 44,
                flexShrink: 0,
                borderRadius: 999,
                background: trackColor,
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: 2,
                  left: knobLeft,
                  height: 20,
                  width: 20,
                  borderRadius: '50%',
                  background: 'white',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.4)',
                }}
              />
            </span>
          </div>

          <div style={{marginTop: 20}}>
            <label style={labelStyle}>Valor gatilho</label>
            <div style={{position: 'relative'}}>
              <span
                style={{
                  position: 'absolute',
                  left: 16,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  fontSize: 16,
                  fontWeight: 600,
                  color: 'rgba(255,255,255,0.4)',
                }}
              >
                R$
              </span>
              <div
                style={{
                  height: 56,
                  width: '100%',
                  boxSizing: 'border-box',
                  borderRadius: 12,
                  border: `1px solid ${
                    focusField === 'gatilho' ? 'rgba(255,106,0,0.5)' : 'rgba(255,255,255,0.08)'
                  }`,
                  background: 'rgba(255,255,255,0.03)',
                  padding: '0 16px 0 48px',
                  display: 'flex',
                  alignItems: 'center',
                  fontSize: 24,
                  fontWeight: 600,
                  fontVariantNumeric: 'tabular-nums',
                  color: 'white',
                }}
              >
                {gatilhoText}
                <Caret visible={focusField === 'gatilho'} />
              </div>
            </div>
            <p style={{marginTop: 6, fontSize: 12, color: 'rgba(255,255,255,0.45)'}}>
              Saca todo o saldo disponível ao atingir este valor.
            </p>
          </div>

          <div
            style={{
              marginTop: 20,
              display: 'flex',
              alignItems: 'flex-start',
              gap: 8,
              borderRadius: 12,
              border: `1px solid rgba(255,181,102,0.25)`,
              background: 'rgba(255,181,102,0.08)',
              padding: 12,
              fontSize: 12,
              lineHeight: 1.5,
              color: C.warn,
            }}
          >
            <Info size={14} style={{marginTop: 2, flexShrink: 0}} />
            <span>
              O saque respeita o saldo disponível na conta; varre até o máximo possível,
              descontada a taxa.
            </span>
          </div>

          <div
            style={{
              marginTop: 16,
              borderRadius: 12,
              border: '1px solid rgba(255,255,255,0.06)',
              background: 'rgba(255,255,255,0.02)',
              padding: '12px 16px',
              fontSize: 13,
              color: 'rgba(255,255,255,0.45)',
            }}
          >
            {toggleOn ? 'Último saque automático: hoje às 06:30' : 'Nenhum saque automático executado ainda.'}
          </div>
        </section>

        {/* Conta de destino */}
        <section
          style={{
            flex: 1,
            borderRadius: 24,
            border: '1px solid rgba(255,255,255,0.08)',
            background: 'rgba(0,0,0,0.4)',
            padding: 24,
          }}
        >
          <div style={{display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20}}>
            <UserRound size={16} color={C.accent} />
            <h3 style={{fontSize: 14, fontWeight: 600, color: 'white', margin: 0}}>
              Conta de destino
            </h3>
          </div>

          <div style={{display: 'flex', flexDirection: 'column', gap: 16}}>
            <div>
              <label style={labelStyle}>Nome do recebedor</label>
              <div style={inputBase(false)}>Ruan Pablo</div>
            </div>

            <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12}}>
              <div>
                <label style={labelStyle}>Tipo de chave</label>
                <div style={inputBase(false)}>E-mail</div>
              </div>
              <div>
                <label style={labelStyle}>CPF/CNPJ</label>
                <div style={{...inputBase(false), color: 'rgba(255,255,255,0.3)'}}>
                  000.000.000-00
                </div>
              </div>
            </div>

            <div>
              <label style={labelStyle}>Chave PIX</label>
              <div style={{position: 'relative'}}>
                <KeyRound
                  size={16}
                  color="rgba(255,255,255,0.3)"
                  style={{
                    position: 'absolute',
                    left: 14,
                    top: '50%',
                    transform: 'translateY(-50%)',
                  }}
                />
                <div style={{...inputBase(focusField === 'chave'), paddingLeft: 40}}>
                  {chaveText}
                  <Caret visible={focusField === 'chave'} />
                </div>
              </div>
              <p style={{marginTop: 6, fontSize: 12, color: 'rgba(255,255,255,0.4)'}}>
                CPF/CNPJ obrigatório para e-mail, telefone ou aleatória.
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Footer */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          gap: 12,
          borderRadius: 16,
          border: '1px solid rgba(255,255,255,0.08)',
          background: 'rgba(0,0,0,0.3)',
          padding: '16px 24px',
        }}
      >
        <div
          style={{
            display: 'flex',
            height: 44,
            minWidth: 160,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            borderRadius: 12,
            padding: '0 24px',
            fontSize: 14,
            fontWeight: 600,
            color: 'white',
            background: `linear-gradient(180deg, ${C.accent} 0%, ${C.brand} 60%, #e85d00 100%)`,
            transform: saved ? `scale(${savePopScale})` : 'scale(1)',
          }}
        >
          {saved ? (
            <>
              <Check size={16} /> Salvo!
            </>
          ) : (
            'Salvar configuração'
          )}
        </div>
      </div>
    </div>
  );
};
