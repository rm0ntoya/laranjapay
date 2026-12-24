/**
 * Tela de manutenção global. Renderizada pelo gate em routes/__root.tsx quando o modo
 * manutenção está ligado (platform_settings.maintenance_mode) e o visitante não é admin.
 * Standalone e dark por design — não depende do tema do painel.
 */
export function MaintenanceScreen() {
  return (
    <div className="lp-maint">
      <style>{maintenanceCss}</style>

      <div className="lp-maint__glow" aria-hidden />
      <div className="lp-maint__grid" aria-hidden />

      <main className="lp-maint__card">
        <div className="lp-maint__badge">
          <span className="lp-maint__dot" />
          Manutenção programada
        </div>

        <div className="lp-maint__logo">
          <img src="/laranjapay-logo.png" alt="LaranjaPay" />
        </div>

        <h1 className="lp-maint__title">
          Estamos deixando tudo <span>ainda melhor</span>
        </h1>

        <p className="lp-maint__text">
          No momento a LaranjaPay está em manutenção. Estamos trabalhando em melhorias
          para deixar sua experiência mais rápida e segura. Pedimos desculpas pelo
          transtorno — voltamos em instantes.
        </p>

        <div className="lp-maint__bar" aria-hidden>
          <span />
        </div>

        <p className="lp-maint__foot">
          Seu saldo e seus dados estão seguros. Obrigado pela paciência. 🧡
        </p>
      </main>

      <footer className="lp-maint__brand">LaranjaPay · Pagamentos</footer>
    </div>
  );
}

const maintenanceCss = `
.lp-maint {
  position: fixed; inset: 0; z-index: 9999;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 28px; padding: 24px; overflow: hidden;
  background: radial-gradient(120% 120% at 50% 0%, #12100c 0%, #060504 55%, #030302 100%);
  color: #f5f3f0;
  font-family: 'Geist', 'Inter', system-ui, -apple-system, sans-serif;
  text-align: center;
}
.lp-maint__glow {
  position: absolute; top: -30%; left: 50%; transform: translateX(-50%);
  width: 720px; height: 720px; pointer-events: none;
  background: radial-gradient(circle, rgba(255,106,0,0.28) 0%, rgba(255,106,0,0.06) 40%, transparent 70%);
  filter: blur(20px); animation: lp-pulse 4.5s ease-in-out infinite;
}
.lp-maint__grid {
  position: absolute; inset: 0; pointer-events: none; opacity: 0.4;
  background-image:
    linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px);
  background-size: 44px 44px;
  mask-image: radial-gradient(ellipse 70% 60% at 50% 40%, #000 30%, transparent 75%);
}
.lp-maint__card {
  position: relative; z-index: 1; max-width: 520px; width: 100%;
  display: flex; flex-direction: column; align-items: center; gap: 20px;
  animation: lp-rise 0.7s cubic-bezier(0.16,1,0.3,1) both;
}
.lp-maint__badge {
  display: inline-flex; align-items: center; gap: 8px;
  padding: 7px 14px; border-radius: 999px;
  border: 1px solid rgba(255,106,0,0.35);
  background: rgba(255,106,0,0.08);
  color: #ffb37a; font-size: 12.5px; font-weight: 600; letter-spacing: 0.04em;
  text-transform: uppercase;
}
.lp-maint__dot {
  width: 7px; height: 7px; border-radius: 999px; background: #ff8a3d;
  box-shadow: 0 0 0 0 rgba(255,138,61,0.6); animation: lp-blink 1.8s ease-in-out infinite;
}
.lp-maint__logo img {
  height: 46px; width: auto; object-fit: contain;
  filter: drop-shadow(0 8px 30px rgba(255,106,0,0.25));
}
.lp-maint__title {
  font-size: clamp(28px, 6vw, 40px); line-height: 1.1; font-weight: 700;
  letter-spacing: -0.02em; margin: 0;
}
.lp-maint__title span {
  background: linear-gradient(100deg, #ff8a3d, #ff6a00);
  -webkit-background-clip: text; background-clip: text; color: transparent;
}
.lp-maint__text {
  margin: 0; font-size: 16px; line-height: 1.6; color: #b9b3ab; max-width: 440px;
}
.lp-maint__bar {
  width: 200px; height: 5px; border-radius: 999px; overflow: hidden;
  background: rgba(255,255,255,0.07); margin-top: 6px;
}
.lp-maint__bar span {
  display: block; height: 100%; width: 40%; border-radius: 999px;
  background: linear-gradient(90deg, #ff6a00, #ffb37a);
  animation: lp-slide 1.8s ease-in-out infinite;
}
.lp-maint__foot {
  margin: 4px 0 0; font-size: 13.5px; color: #7d7870;
}
.lp-maint__brand {
  position: relative; z-index: 1; font-size: 12px; letter-spacing: 0.06em;
  color: #4f4b45; text-transform: uppercase;
}
@keyframes lp-rise { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
@keyframes lp-pulse { 0%,100% { opacity: 0.7; transform: translateX(-50%) scale(1); } 50% { opacity: 1; transform: translateX(-50%) scale(1.08); } }
@keyframes lp-blink { 0%,100% { box-shadow: 0 0 0 0 rgba(255,138,61,0.55); } 50% { box-shadow: 0 0 0 6px rgba(255,138,61,0); } }
@keyframes lp-slide { 0% { transform: translateX(-120%); } 100% { transform: translateX(320%); } }
@media (prefers-reduced-motion: reduce) {
  .lp-maint__glow, .lp-maint__dot, .lp-maint__bar span, .lp-maint__card { animation: none; }
}
`;
