import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {Zap, UserPlus, Link2, Wallet} from 'lucide-react';
import {Background} from '../../components/Background';
import {Camera} from '../../components/Camera';
import {C, fontMono, fontSans} from '../../lib/theme';
import {EASE_INOUT, enter} from '../../lib/anim';
import {TY} from '../lib/timings-yt';

const CARDS = [
  {icon: Zap, titulo: 'Extensão grátis', sub: 'criar e usar custa R$ 0'},
  {icon: UserPlus, titulo: 'Contas ilimitadas', sub: 'quantas você precisar'},
  {icon: Link2, titulo: 'Link de revenda', sub: 'entrega automática por e-mail'},
  {icon: Wallet, titulo: 'Você recebe 80%', sub: 'taxa de 20% só na venda'},
];

/**
 * Y14 — recap em bento. O quarto card é o que mantém o claim honesto: diz
 * quanto você recebe E de onde sai a taxa (o vídeo repete em várias cenas
 * que criar/usar é 100% grátis — isso só é verdade porque a taxa de 20%
 * mora explicitamente na venda, não na conta).
 */
export const Y14Recap: React.FC = () => {
  const frame = useCurrentFrame();
  const starts = [TY.y14.card1Start, TY.y14.card2Start, TY.y14.card3Start, TY.y14.card4Start];

  const tilt = interpolate(frame, [TY.y14.tiltStart, TY.y14.dur], [0.6, -0.6], {
    easing: EASE_INOUT,
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const zoom = interpolate(frame, [0, TY.y14.dur], [1.04, 1.0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill>
      <Background />
      <Camera zoom={zoom} tilt={tilt}>
        <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', gap: 40}}>
          <span
            style={{
              fontFamily: fontMono,
              fontSize: 20,
              letterSpacing: '0.4em',
              textTransform: 'uppercase',
              color: C.accent,
            }}
          >
            Resumindo
          </span>
          <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24}}>
            {CARDS.map((card, i) => {
              const p = enter(frame, starts[i], 22);
              const Icon = card.icon;
              return (
                <div
                  key={card.titulo}
                  className="rounded-3xl border border-white/[0.08]"
                  style={{
                    width: 480,
                    padding: 32,
                    background: 'rgba(255,255,255,0.02)',
                    boxShadow: '0 60px 160px -40px rgba(255,106,0,0.25)',
                    opacity: p,
                    transform: `translateY(${(1 - p) * 26}px)`,
                    fontFamily: fontSans,
                  }}
                >
                  <Icon size={28} style={{color: C.accent}} />
                  <p style={{marginTop: 16, fontSize: 30, fontWeight: 700, color: 'white'}}>
                    {card.titulo}
                  </p>
                  <p style={{marginTop: 6, fontSize: 17, color: 'rgba(255,255,255,0.5)'}}>
                    {card.sub}
                  </p>
                </div>
              );
            })}
          </div>
        </AbsoluteFill>
      </Camera>
    </AbsoluteFill>
  );
};
