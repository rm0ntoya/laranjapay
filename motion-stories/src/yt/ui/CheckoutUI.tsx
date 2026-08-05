import {Check} from 'lucide-react';
import {C, fontMono, fontSans} from '../../lib/theme';
import {formatBRL} from '../../lib/format';

/** Testa se (row, col) cai dentro do "olho" de localização (5x5) que
 * começa em (r0, c0): borda preta, anel branco, ponto central preto —
 * igual ao padrão de finder pattern de um QR real. */
const isFinderCell = (row: number, col: number, r0: number, c0: number): boolean | null => {
  const dr = row - r0;
  const dc = col - c0;
  if (dr < 0 || dr > 4 || dc < 0 || dc > 4) return null;
  if (dr === 0 || dr === 4 || dc === 0 || dc === 4) return true;
  if (dr === 2 && dc === 2) return true;
  return false;
};

/** Grade 13x13: três olhos de localização (canto sup-esq, sup-dir,
 * inf-esq — QR real não tem olho no quarto canto) mais ruído hash
 * determinístico no resto, pra não virar listra diagonal óbvia. */
const isQrCellOn = (row: number, col: number): boolean => {
  const corners: Array<[number, number]> = [
    [0, 0],
    [0, 8],
    [8, 0],
  ];
  for (const [r0, c0] of corners) {
    const finder = isFinderCell(row, col, r0, c0);
    if (finder !== null) return finder;
  }
  const hash = (row * 131 + col * 977 + row * col * 53) % 101;
  return hash < 45;
};

type CheckoutUIProps = {
  titulo: string;
  valorCents: number;
  pago?: boolean;
  /** 0-1: animação do carimbo "PAGO". */
  pagoProgress?: number;
};

/**
 * Checkout /pay/<slug> como o COMPRADOR vê. Pix-only — links Lovable são
 * PIX-only por regra do produto.
 */
export const CheckoutUI: React.FC<CheckoutUIProps> = ({
  titulo,
  valorCents,
  pago = false,
  pagoProgress = 0,
}) => {
  const p = Math.min(1, Math.max(0, pagoProgress));
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: '#050505',
        display: 'grid',
        placeItems: 'center',
        fontFamily: fontSans,
      }}
    >
      <div
        className="rounded-3xl border border-white/[0.08]"
        style={{
          width: 520,
          padding: 36,
          textAlign: 'center',
          background: 'rgba(255,255,255,0.02)',
          boxShadow: '0 60px 160px -40px rgba(255,106,0,0.25)',
        }}
      >
        <p
          style={{
            fontFamily: fontMono,
            fontSize: 11,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: C.accent,
          }}
        >
          Pagamento Pix
        </p>
        <h2 style={{marginTop: 10, fontSize: 22, fontWeight: 700, color: 'white'}}>{titulo}</h2>
        <p
          style={{
            marginTop: 6,
            fontFamily: fontMono,
            fontSize: 34,
            fontWeight: 700,
            color: 'white',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {formatBRL(valorCents / 100)}
        </p>

        <div
          style={{
            margin: '26px auto 0',
            width: 240,
            height: 240,
            borderRadius: 20,
            background: 'white',
            display: 'grid',
            placeItems: 'center',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* QR estilizado: grade determinística, sem lib externa. A
              expressão original do plano (linear em `i`, mod 3) rendia
              listras diagonais óbvias, não um QR — trocada por três
              "olhos" de localização (padrão real de QR, cantos
              superior-esquerdo/direito e inferior-esquerdo) mais ruído
              hash determinístico no resto da grade, pra ler como QR
              plausível num still. */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(13, 14px)',
              gridAutoRows: 14,
              gap: 2,
            }}
          >
            {Array.from({length: 169}).map((_, i) => {
              const row = Math.floor(i / 13);
              const col = i % 13;
              const on = isQrCellOn(row, col);
              return (
                <span
                  key={i}
                  style={{
                    background: on ? '#050505' : 'transparent',
                    borderRadius: 2,
                  }}
                />
              );
            })}
          </div>
          {pago ? (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(5,5,5,0.88)',
                display: 'grid',
                placeItems: 'center',
                opacity: p,
              }}
            >
              <div style={{textAlign: 'center', transform: `scale(${0.7 + p * 0.3})`}}>
                <Check size={54} style={{color: C.ok}} />
                <p
                  style={{
                    marginTop: 8,
                    fontFamily: fontMono,
                    fontSize: 22,
                    fontWeight: 700,
                    letterSpacing: '0.15em',
                    color: C.ok,
                  }}
                >
                  PAGO
                </p>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
