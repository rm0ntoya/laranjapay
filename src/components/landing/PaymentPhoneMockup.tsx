"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";

const INJECTED_STYLES = `
  .ultra-iphone-bezel { background:#0b1020; box-shadow:inset 0 0 0 2px #3f3f52,inset 0 0 0 7px #05060d,0 40px 80px -20px rgba(11,61,145,.45),0 15px 30px -10px rgba(11,61,145,.3); transform-style:preserve-3d; }
  .ultra-hardware-btn { background:linear-gradient(90deg,#3a3a4a,#15151f); box-shadow:-2px 0 5px rgba(0,0,0,.5),inset -1px 0 1px rgba(255,255,255,.15); }
  .ultra-screen-glare { background:linear-gradient(115deg,rgba(255,255,255,.10),transparent 42%); }
  .ultra-widget-depth { background:linear-gradient(180deg,rgba(255,255,255,.06),rgba(255,255,255,.015)); box-shadow:0 10px 22px rgba(0,0,0,.3),inset 0 1px 1px rgba(255,255,255,.06); border:1px solid rgba(255,255,255,.05); }
  .ultra-floating-badge { background:rgba(255,255,255,.92); backdrop-filter:blur(20px); box-shadow:0 1px 1px rgba(255,255,255,.6),0 24px 50px -16px rgba(11,61,145,.35); border:1px solid rgba(11,61,145,.08); }
  .ultra-progress-ring { transform:rotate(-90deg); transform-origin:center; stroke-dasharray:402; stroke-dashoffset:402; stroke-linecap:round; }
`;

export interface PaymentPhoneMockupProps {
  metricValue?: number;
  metricLabel?: string;
  animate?: boolean;
  className?: string;
}

export function PaymentPhoneMockup({
  metricValue = 99,
  metricLabel = "Aprovação em %",
  animate = true,
  className,
}: PaymentPhoneMockupProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const mockupRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!animate || !wrapperRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        ".ultra-mockup-wrapper",
        { y: 220, z: -400, rotationX: 40, rotationY: -24, autoAlpha: 0, scale: 0.7 },
        {
          y: 0,
          z: 0,
          rotationX: 0,
          rotationY: 0,
          autoAlpha: 1,
          scale: 1,
          ease: "expo.out",
          duration: 2.2,
        },
      );
      gsap.fromTo(
        ".ultra-phone-widget",
        { y: 40, autoAlpha: 0, scale: 0.95 },
        { y: 0, autoAlpha: 1, scale: 1, stagger: 0.15, duration: 1.4, delay: 0.5 },
      );
      gsap.to(".ultra-progress-ring", { strokeDashoffset: 44, duration: 2, delay: 0.8 });
      gsap.to(".ultra-counter-val", {
        innerHTML: metricValue,
        snap: { innerHTML: 1 },
        duration: 2,
        ease: "expo.out",
        delay: 0.8,
      });
      gsap.fromTo(
        ".ultra-floating",
        { y: 80, autoAlpha: 0, scale: 0.7 },
        { y: 0, autoAlpha: 1, scale: 1, stagger: 0.2, duration: 1.4, delay: 1 },
      );
    }, wrapperRef.current);

    return () => ctx.revert();
  }, [animate, metricValue]);

  useEffect(() => {
    const handleMouseMove = (event: MouseEvent) => {
      const mockup = mockupRef.current;
      if (!mockup) return;
      gsap.to(mockup, {
        rotationY: (event.clientX / window.innerWidth - 0.5) * 18,
        rotationX: -(event.clientY / window.innerHeight - 0.5) * 18,
        ease: "power3.out",
        duration: 1.2,
      });
    };
    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, []);

  return (
    <div ref={wrapperRef} className={className}>
      <style>{INJECTED_STYLES}</style>
      <div className="ultra-mockup-wrapper relative z-20 mx-auto" style={{ perspective: "1200px" }}>
        <div
          ref={mockupRef}
          className="ultra-iphone-bezel relative h-[590px] w-[286px] rounded-[48px] p-[10px]"
        >
          <span className="ultra-hardware-btn absolute -left-1 top-28 h-16 w-1 rounded-l" />
          <span className="ultra-hardware-btn absolute -right-1 top-36 h-20 w-1 rounded-r" />
          <div className="relative h-full overflow-hidden rounded-[39px] bg-lp-surface-deep px-5 pb-6 pt-12">
            <div className="absolute left-1/2 top-4 h-6 w-24 -translate-x-1/2 rounded-full bg-lp-surface" />
            <div className="ultra-screen-glare pointer-events-none absolute inset-0 z-30" />
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase tracking-[0.24em] text-lp-muted">LaranjaPay</p>
              <span className="rounded-full bg-lp-orange-light/15 px-2 py-0.5 text-[10px] font-medium text-lp-orange-light">
                Online
              </span>
            </div>
            <div className="ultra-phone-widget relative mx-auto mt-8 flex h-44 w-44 items-center justify-center">
              <svg viewBox="0 0 150 150" className="absolute inset-0 h-full w-full" aria-hidden="true">
                <circle
                  cx="75"
                  cy="75"
                  r="64"
                  fill="none"
                  stroke="color-mix(in oklab,var(--color-lp-orange-light) 14%,transparent)"
                  strokeWidth="7"
                />
                <circle
                  className="ultra-progress-ring"
                  cx="75"
                  cy="75"
                  r="64"
                  fill="none"
                  stroke="var(--color-lp-orange-light)"
                  strokeWidth="7"
                />
              </svg>
              <div className="text-center text-lp-foreground">
                <strong className="ultra-counter-val block text-5xl font-light">0</strong>
                <span className="mt-1 block text-xs text-lp-muted">{metricLabel}</span>
              </div>
            </div>
            <div className="ultra-phone-widget ultra-widget-depth mt-8 rounded-2xl p-4">
              <span className="text-xs text-lp-muted">Saldo disponível</span>
              <p className="mt-1 text-lg font-semibold text-lp-foreground">R$ 48.720,00</p>
              <p className="mt-0.5 text-xs text-lp-orange-light">+18% hoje</p>
            </div>
            <div className="ultra-phone-widget ultra-widget-depth mt-3 flex items-center gap-3 rounded-2xl p-4">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-lp-orange-light/15 text-lp-orange-light">
                ↓
              </span>
              <div>
                <p className="text-sm text-lp-foreground">Pix recebido · agora</p>
                <p className="text-xs text-lp-muted">Líquido R$ 979,50</p>
              </div>
            </div>
          </div>
        </div>

        <div className="ultra-floating ultra-floating-badge absolute -right-10 top-20 rounded-2xl px-5 py-4 md:-right-24">
          <p className="text-xs text-[#5b6478]">Pagamento aprovado</p>
          <p className="mt-1 text-xl font-semibold text-[#0b1020]">R$ 2.490,00</p>
        </div>
        <div className="ultra-floating ultra-floating-badge absolute -left-8 bottom-24 rounded-2xl px-5 py-4 md:-left-24">
          <p className="text-xs text-[#5b6478]">Liquidação</p>
          <p className="mt-1 text-sm font-semibold text-[#0b1020]">Disponível na hora ✓</p>
        </div>
      </div>
    </div>
  );
}

export default PaymentPhoneMockup;
