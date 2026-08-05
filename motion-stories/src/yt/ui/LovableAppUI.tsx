import {C, fontMono, fontSans} from '../../lib/theme';

type LovableAppUIProps = {
  creditos: number | 'infinito';
  paywall?: boolean;
  /** 0-1: quanto a cena está dessaturada (Y02 usa 1 no fim). */
  desaturado?: number;
  prompt?: string;
  resposta?: boolean;
  /** 0-1: intensidade do glow laranja no contador (Y09). */
  bloom?: number;
};

/**
 * Mock neutro do Lovable. Cinza intencional (paleta do vídeo é laranja —
 * ver Global Constraints): o produto de terceiro não pode competir com a
 * marca, e nada de azul/roxo.
 */
export const LovableAppUI: React.FC<LovableAppUIProps> = ({
  creditos,
  paywall = false,
  desaturado = 0,
  prompt = '',
  resposta = false,
  bloom = 0,
}) => {
  // Clampado igual a `desaturado` — sem isso, um `bloom` negativo vira raio
  // de blur negativo no box-shadow (CSS inválido: o motor descarta a
  // declaração inteira e o glow some, em vez de degradar).
  const b = Math.min(1, Math.max(0, bloom));
  return (
  <div
    style={{
      position: 'absolute',
      inset: 0,
      background: '#0f0f0f',
      fontFamily: fontSans,
      filter: `grayscale(${Math.min(1, Math.max(0, desaturado))})`,
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    {/* Topbar com o contador de créditos */}
    <div
      style={{
        height: 68,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 28px',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
      }}
    >
      <span style={{fontSize: 16, fontWeight: 600, color: 'rgba(255,255,255,0.75)'}}>Lovable</span>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '8px 16px',
          borderRadius: 999,
          background: 'rgba(255,255,255,0.05)',
          border: '1px solid rgba(255,255,255,0.08)',
          boxShadow: b > 0 ? `0 0 ${40 * b}px rgba(255,106,0,${0.7 * b})` : 'none',
        }}
      >
        <span style={{fontFamily: fontMono, fontSize: 12, color: 'rgba(255,255,255,0.45)'}}>
          CRÉDITOS
        </span>
        <span
          style={{
            fontFamily: fontMono,
            fontSize: creditos === 'infinito' ? 30 : 24,
            fontWeight: 700,
            fontVariantNumeric: 'tabular-nums',
            color: creditos === 'infinito' ? C.brand : 'rgba(255,255,255,0.85)',
            lineHeight: 1,
          }}
        >
          {creditos === 'infinito' ? '∞' : creditos}
        </span>
      </div>
    </div>

    {/* Área de chat */}
    <div style={{flex: 1, padding: 28, display: 'flex', flexDirection: 'column', gap: 14}}>
      {prompt ? (
        <div
          style={{
            alignSelf: 'flex-end',
            maxWidth: '60%',
            padding: '12px 16px',
            borderRadius: 16,
            background: 'rgba(255,255,255,0.08)',
            color: 'rgba(255,255,255,0.85)',
            fontSize: 15,
          }}
        >
          {prompt}
        </div>
      ) : null}
      {resposta ? (
        <div
          style={{
            alignSelf: 'flex-start',
            maxWidth: '70%',
            padding: '12px 16px',
            borderRadius: 16,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.06)',
            color: 'rgba(255,255,255,0.7)',
            fontSize: 15,
          }}
        >
          Pronto — publiquei a alteração na sua página.
        </div>
      ) : null}
    </div>

    {paywall ? (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'rgba(0,0,0,0.7)',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <div
          className="rounded-3xl border border-white/[0.1]"
          style={{width: 480, padding: 32, background: '#141414', textAlign: 'center'}}
        >
          <p style={{fontSize: 20, fontWeight: 700, color: 'white'}}>Você ficou sem créditos</p>
          <p style={{marginTop: 8, fontSize: 15, color: 'rgba(255,255,255,0.5)'}}>
            Faça upgrade do plano pra continuar gerando.
          </p>
          <div
            style={{
              marginTop: 22,
              height: 44,
              borderRadius: 12,
              display: 'grid',
              placeItems: 'center',
              background: 'rgba(255,255,255,0.12)',
              color: 'rgba(255,255,255,0.55)',
              fontWeight: 600,
            }}
          >
            Upgrade to continue
          </div>
        </div>
      </div>
    ) : null}
  </div>
  );
};
