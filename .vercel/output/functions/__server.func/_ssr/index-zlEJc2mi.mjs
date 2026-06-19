import { j as jsxRuntimeExports, r as reactExports } from "../_libs/react.mjs";
import { L as Link } from "../_libs/tanstack__react-router.mjs";
import { u as useTheme } from "./use-theme-BK9kquaA.mjs";
import { c as cn } from "./utils-H80jjgLf.mjs";
import { g as gsapWithCSS } from "../_libs/gsap.mjs";
import { l as laranjaPayLogo } from "./laranajapay-logo-DLGNw_6s.mjs";
import { J as LayoutGrid, W as Workflow, o as CodeXml, S as ShieldCheck, b as ArrowRight, X, c as Menu, w as CircleCheck, Q as QrCode, K as Send, N as ReceiptText, m as ChartColumn, n as Users, O as FileSpreadsheet, T as FingerprintPattern, V as Wallet, Y as KeyRound, Z as Webhook, _ as Zap, L as Lock, a as Sun, M as Moon, $ as Instagram, a0 as Twitter, a1 as Github, a2 as ChevronDown } from "../_libs/lucide-react.mjs";
import { A as AnimatePresence, m as motion } from "../_libs/framer-motion.mjs";
import "../_libs/tanstack__router-core.mjs";
import "../_libs/cookie-es.mjs";
import "../_libs/seroval.mjs";
import "../_libs/seroval-plugins.mjs";
import "../_libs/tanstack__history.mjs";
import "node:stream/web";
import "node:stream";
import "../_libs/react-dom.mjs";
import "util";
import "async_hooks";
import "crypto";
import "stream";
import "../_libs/isbot.mjs";
import "../_libs/clsx.mjs";
import "../_libs/tailwind-merge.mjs";
import "../_libs/motion-dom.mjs";
import "../_libs/motion-utils.mjs";
const DEFAULT_MARKERS = [
  { lat: 37.78, lng: -122.42, label: "San Francisco" },
  { lat: 51.51, lng: -0.13, label: "London" },
  { lat: 35.68, lng: 139.69, label: "Tokyo" },
  { lat: -33.87, lng: 151.21, label: "Sydney" },
  { lat: 1.35, lng: 103.82, label: "Singapore" },
  { lat: 55.76, lng: 37.62, label: "Moscow" },
  { lat: -23.55, lng: -46.63, label: "São Paulo" },
  { lat: 19.43, lng: -99.13, label: "Mexico City" },
  { lat: 28.61, lng: 77.21, label: "Delhi" },
  { lat: 36.19, lng: 44.01, label: "Erbil" }
];
const DEFAULT_CONNECTIONS = [
  { from: [37.78, -122.42], to: [51.51, -0.13] },
  { from: [51.51, -0.13], to: [35.68, 139.69] },
  { from: [35.68, 139.69], to: [-33.87, 151.21] },
  { from: [37.78, -122.42], to: [1.35, 103.82] },
  { from: [51.51, -0.13], to: [28.61, 77.21] },
  { from: [37.78, -122.42], to: [-23.55, -46.63] },
  { from: [1.35, 103.82], to: [-33.87, 151.21] },
  { from: [28.61, 77.21], to: [36.19, 44.01] },
  { from: [51.51, -0.13], to: [36.19, 44.01] }
];
function latLngToXYZ(lat, lng, radius) {
  const phi = (90 - lat) * Math.PI / 180;
  const theta = (lng + 180) * Math.PI / 180;
  return [
    -(radius * Math.sin(phi) * Math.cos(theta)),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  ];
}
function rotateY(x, y, z, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [x * cos + z * sin, y, -x * sin + z * cos];
}
function rotateX(x, y, z, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [x, y * cos - z * sin, y * sin + z * cos];
}
function project(x, y, z, cx, cy, fov) {
  const scale = fov / (fov + z);
  return [x * scale + cx, y * scale + cy, z];
}
function Component({
  className,
  dotColor = "rgba(226, 90, 18, ALPHA)",
  arcColor = "rgba(226, 90, 18, 0.5)",
  markerColor = "rgba(249, 115, 22, 1)",
  autoRotateSpeed = 2e-3,
  connections = DEFAULT_CONNECTIONS,
  markers = DEFAULT_MARKERS
}) {
  const canvasRef = reactExports.useRef(null);
  const rotYRef = reactExports.useRef(0.4);
  const rotXRef = reactExports.useRef(0.3);
  const dragRef = reactExports.useRef({ active: false, startX: 0, startY: 0, startRotY: 0, startRotX: 0 });
  const animRef = reactExports.useRef(0);
  const timeRef = reactExports.useRef(0);
  const dotsRef = reactExports.useRef([]);
  reactExports.useEffect(() => {
    const dots = [];
    const numDots = 1200;
    const goldenRatio = (1 + Math.sqrt(5)) / 2;
    for (let i = 0; i < numDots; i++) {
      const theta = 2 * Math.PI * i / goldenRatio;
      const phi = Math.acos(1 - 2 * (i + 0.5) / numDots);
      const x = Math.cos(theta) * Math.sin(phi);
      const y = Math.cos(phi);
      const z = Math.sin(theta) * Math.sin(phi);
      dots.push([x, y, z]);
    }
    dotsRef.current = dots;
  }, []);
  const draw = reactExports.useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w, h) * 0.38;
    const fov = 600;
    if (!dragRef.current.active) {
      rotYRef.current += autoRotateSpeed;
    }
    timeRef.current += 0.015;
    const time = timeRef.current;
    ctx.clearRect(0, 0, w, h);
    const glowGrad = ctx.createRadialGradient(cx, cy, radius * 0.8, cx, cy, radius * 1.5);
    glowGrad.addColorStop(0, "rgba(226, 90, 18, 0.05)");
    glowGrad.addColorStop(1, "rgba(226, 90, 18, 0)");
    ctx.fillStyle = glowGrad;
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(226, 90, 18, 0.1)";
    ctx.lineWidth = 1;
    ctx.stroke();
    const ry = rotYRef.current;
    const rx = rotXRef.current;
    const dots = dotsRef.current;
    for (let i = 0; i < dots.length; i++) {
      let [x, y, z] = dots[i];
      x *= radius;
      y *= radius;
      z *= radius;
      [x, y, z] = rotateX(x, y, z, rx);
      [x, y, z] = rotateY(x, y, z, ry);
      if (z > 0) continue;
      const [sx, sy] = project(x, y, z, cx, cy, fov);
      const depthAlpha = Math.max(0.1, 1 - (z + radius) / (2 * radius));
      const dotSize = 1 + depthAlpha * 0.8;
      ctx.beginPath();
      ctx.arc(sx, sy, dotSize, 0, Math.PI * 2);
      ctx.fillStyle = dotColor.replace("ALPHA", depthAlpha.toFixed(2));
      ctx.fill();
    }
    for (const conn of connections) {
      const [lat1, lng1] = conn.from;
      const [lat2, lng2] = conn.to;
      let [x1, y1, z1] = latLngToXYZ(lat1, lng1, radius);
      let [x2, y2, z2] = latLngToXYZ(lat2, lng2, radius);
      [x1, y1, z1] = rotateX(x1, y1, z1, rx);
      [x1, y1, z1] = rotateY(x1, y1, z1, ry);
      [x2, y2, z2] = rotateX(x2, y2, z2, rx);
      [x2, y2, z2] = rotateY(x2, y2, z2, ry);
      if (z1 > radius * 0.3 && z2 > radius * 0.3) continue;
      const [sx1, sy1] = project(x1, y1, z1, cx, cy, fov);
      const [sx2, sy2] = project(x2, y2, z2, cx, cy, fov);
      const midX = (x1 + x2) / 2;
      const midY = (y1 + y2) / 2;
      const midZ = (z1 + z2) / 2;
      const midLen = Math.sqrt(midX * midX + midY * midY + midZ * midZ);
      const arcHeight = radius * 1.25;
      const elevX = midX / midLen * arcHeight;
      const elevY = midY / midLen * arcHeight;
      const elevZ = midZ / midLen * arcHeight;
      const [scx, scy] = project(elevX, elevY, elevZ, cx, cy, fov);
      ctx.beginPath();
      ctx.moveTo(sx1, sy1);
      ctx.quadraticCurveTo(scx, scy, sx2, sy2);
      ctx.strokeStyle = arcColor;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      const t = (Math.sin(time * 1.2 + lat1 * 0.1) + 1) / 2;
      const tx = (1 - t) * (1 - t) * sx1 + 2 * (1 - t) * t * scx + t * t * sx2;
      const ty = (1 - t) * (1 - t) * sy1 + 2 * (1 - t) * t * scy + t * t * sy2;
      ctx.beginPath();
      ctx.arc(tx, ty, 2, 0, Math.PI * 2);
      ctx.fillStyle = markerColor;
      ctx.fill();
    }
    for (const marker of markers) {
      let [x, y, z] = latLngToXYZ(marker.lat, marker.lng, radius);
      [x, y, z] = rotateX(x, y, z, rx);
      [x, y, z] = rotateY(x, y, z, ry);
      if (z > radius * 0.1) continue;
      const [sx, sy] = project(x, y, z, cx, cy, fov);
      const pulse = Math.sin(time * 2 + marker.lat) * 0.5 + 0.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 4 + pulse * 4, 0, Math.PI * 2);
      ctx.strokeStyle = markerColor.replace("1)", `${0.2 + pulse * 0.15})`);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = markerColor;
      ctx.fill();
      if (marker.label) {
        ctx.font = "10px system-ui, sans-serif";
        ctx.fillStyle = markerColor.replace("1)", "0.6)");
        ctx.fillText(marker.label, sx + 8, sy + 3);
      }
    }
    animRef.current = requestAnimationFrame(draw);
  }, [dotColor, arcColor, markerColor, autoRotateSpeed, connections, markers]);
  reactExports.useEffect(() => {
    animRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animRef.current);
  }, [draw]);
  const onPointerDown = reactExports.useCallback((e) => {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startRotY: rotYRef.current,
      startRotX: rotXRef.current
    };
    e.target.setPointerCapture(e.pointerId);
  }, []);
  const onPointerMove = reactExports.useCallback((e) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    rotYRef.current = dragRef.current.startRotY + dx * 5e-3;
    rotXRef.current = Math.max(-1, Math.min(1, dragRef.current.startRotX + dy * 5e-3));
  }, []);
  const onPointerUp = reactExports.useCallback(() => {
    dragRef.current.active = false;
  }, []);
  return /* @__PURE__ */ jsxRuntimeExports.jsx(
    "canvas",
    {
      ref: canvasRef,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerLeave: onPointerUp,
      className: cn("h-full w-full cursor-grab touch-none select-none active:cursor-grabbing", className)
    }
  );
}
const FEATURES$1 = [
  {
    icon: ChartColumn,
    title: "Análise em tempo real",
    desc: "Insights instantâneos das suas finanças com dashboards ao vivo e dados sempre atualizados."
  },
  {
    icon: ShieldCheck,
    title: "Segurança de nível bancário",
    desc: "Criptografia ponta a ponta, autenticação em dois fatores e conformidade com a LGPD."
  },
  {
    icon: FileSpreadsheet,
    title: "Relatórios personalizáveis",
    desc: "Exporte relatórios financeiros profissionais e prontos para auditoria em poucos cliques."
  }
];
function FeatureSections({ className }) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { className: cn("mx-auto max-w-6xl px-5 py-20", className), children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mx-auto max-w-2xl text-center", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-sm font-semibold uppercase tracking-wider text-lp-orange", children: "Recursos poderosos" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "mt-3 text-3xl font-bold tracking-tight text-foreground md:text-4xl", children: "Tudo que você precisa em um só lugar" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-4 text-muted-foreground", children: "Gerencie, acompanhe e expanda suas finanças com segurança e eficiência." })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3", children: FEATURES$1.map((f) => /* @__PURE__ */ jsxRuntimeExports.jsxs(
      "article",
      {
        className: "group h-full rounded-3xl border border-border bg-card p-7 shadow-soft transition-all duration-300 hover:-translate-y-1.5 hover:border-lp-orange-light/40 hover:shadow-elevated",
        children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-12 w-12 place-items-center rounded-2xl bg-gradient-brand text-primary-foreground shadow-soft transition-transform group-hover:scale-110", children: /* @__PURE__ */ jsxRuntimeExports.jsx(f.icon, { className: "h-6 w-6" }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "mt-5 text-lg font-semibold text-foreground", children: f.title }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-2 text-sm leading-relaxed text-muted-foreground", children: f.desc })
        ]
      },
      f.title
    )) })
  ] });
}
function NavBar({ items, className }) {
  const [activeTab, setActiveTab] = reactExports.useState(items[0].name);
  const [isMobile, setIsMobile] = reactExports.useState(false);
  reactExports.useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: cn("flex justify-center", className), children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex items-center gap-1 rounded-full border border-border bg-background/70 px-1 py-1 shadow-soft backdrop-blur-lg", children: items.map((item) => {
    const Icon = item.icon;
    const isActive = activeTab === item.name;
    return /* @__PURE__ */ jsxRuntimeExports.jsxs(
      "a",
      {
        href: item.url,
        onClick: () => setActiveTab(item.name),
        className: cn(
          "relative cursor-pointer rounded-full px-5 py-2 text-sm font-semibold transition-colors",
          "text-foreground/80 hover:text-primary",
          isActive && "text-primary"
        ),
        children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "hidden md:inline", children: item.name }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "md:hidden", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Icon, { size: 18, strokeWidth: 2.4 }) }),
          isActive && /* @__PURE__ */ jsxRuntimeExports.jsx(
            motion.div,
            {
              layoutId: "tubelight-lamp",
              className: "absolute inset-0 -z-10 rounded-full bg-primary/10",
              transition: { type: "spring", stiffness: 300, damping: 30 },
              children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "absolute -top-2 left-1/2 h-1 w-8 -translate-x-1/2 rounded-t-full bg-primary", children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "absolute -top-2 -left-2 h-6 w-12 rounded-full bg-primary/20 blur-md" }),
                /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "absolute -top-1 h-6 w-8 rounded-full bg-primary/20 blur-md" }),
                /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "absolute top-0 left-2 h-4 w-4 rounded-full bg-primary/20 blur-sm" })
              ] })
            }
          )
        ]
      },
      item.name
    );
  }) }) });
}
const SOCIALS = [
  { icon: Instagram, delay: "400ms", href: "#" },
  { icon: Twitter, delay: "600ms", href: "#" },
  { icon: Github, delay: "800ms", href: "#" }
];
const CIRCLES = [
  { size: 180, delay: "0s" },
  { size: 180, delay: "0.9s" },
  { size: 180, delay: "1.8s" },
  { size: 180, delay: "2.6s" }
];
const GlassCard = reactExports.forwardRef(
  ({
    className,
    title = "LaranjaPay",
    subtitle = "Receba, envie e escale seus pagamentos PIX com uma plataforma feita para crescer junto com você.",
    ctaLabel = "Ver mais",
    ...props
  }, ref) => {
    return /* @__PURE__ */ jsxRuntimeExports.jsxs(
      "div",
      {
        ref,
        className: cn(
          "group relative h-[420px] w-[320px] overflow-hidden rounded-[2rem] border border-border bg-card/70 p-7 shadow-elevated backdrop-blur-xl",
          className
        ),
        ...props,
        children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-lp-orange-light/30 blur-3xl" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute -bottom-20 -left-16 h-52 w-52 rounded-full bg-lp-orange/15 blur-3xl" }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative flex h-full flex-col", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
              /* @__PURE__ */ jsxRuntimeExports.jsxs("h3", { className: "text-2xl font-bold tracking-tight text-foreground", children: [
                title.split("Pay")[0],
                /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-gradient-brand", children: "Pay" })
              ] }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-3 text-sm leading-relaxed text-muted-foreground", children: subtitle })
            ] }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-6 flex items-center justify-between", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex items-center gap-2.5", children: SOCIALS.map(({ icon: Icon, delay, href }, i) => /* @__PURE__ */ jsxRuntimeExports.jsx(
                "a",
                {
                  href,
                  style: { transitionDelay: delay },
                  className: "grid h-9 w-9 place-items-center rounded-xl border border-border bg-background/60 text-muted-foreground transition-all duration-300 hover:-translate-y-1 hover:border-lp-orange-light/50 hover:text-lp-orange",
                  children: /* @__PURE__ */ jsxRuntimeExports.jsx(Icon, { className: "h-4 w-4" })
                },
                i
              )) }),
              /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { className: "inline-flex items-center gap-1 text-sm font-semibold text-lp-orange transition-colors hover:text-foreground", children: [
                ctaLabel,
                /* @__PURE__ */ jsxRuntimeExports.jsx(ChevronDown, { className: "h-4 w-4 transition-transform group-hover:translate-y-0.5" })
              ] })
            ] }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative mt-auto flex h-44 items-center justify-center", children: [
              CIRCLES.map((c, i) => /* @__PURE__ */ jsxRuntimeExports.jsx(
                "div",
                {
                  className: "absolute rounded-full border-2 border-lp-orange-light/40 animate-ultra-ripple",
                  style: {
                    width: `${c.size}px`,
                    height: `${c.size}px`,
                    animationDelay: c.delay
                  }
                },
                i
              )),
              /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "absolute grid h-16 w-16 animate-ultra-float place-items-center rounded-full bg-gradient-brand text-primary-foreground shadow-glow-mint", children: /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-xl font-bold", children: "U" }) })
            ] })
          ] })
        ]
      }
    );
  }
);
GlassCard.displayName = "GlassCard";
const INJECTED_STYLES = `
  .ultra-iphone-bezel { background:#0b1020; box-shadow:inset 0 0 0 2px #3f3f52,inset 0 0 0 7px #05060d,0 40px 80px -20px rgba(11,61,145,.45),0 15px 30px -10px rgba(11,61,145,.3); transform-style:preserve-3d; }
  .ultra-hardware-btn { background:linear-gradient(90deg,#3a3a4a,#15151f); box-shadow:-2px 0 5px rgba(0,0,0,.5),inset -1px 0 1px rgba(255,255,255,.15); }
  .ultra-screen-glare { background:linear-gradient(115deg,rgba(255,255,255,.10),transparent 42%); }
  .ultra-widget-depth { background:linear-gradient(180deg,rgba(255,255,255,.06),rgba(255,255,255,.015)); box-shadow:0 10px 22px rgba(0,0,0,.3),inset 0 1px 1px rgba(255,255,255,.06); border:1px solid rgba(255,255,255,.05); }
  .ultra-floating-badge { background:rgba(255,255,255,.92); backdrop-filter:blur(20px); box-shadow:0 1px 1px rgba(255,255,255,.6),0 24px 50px -16px rgba(11,61,145,.35); border:1px solid rgba(11,61,145,.08); }
  .ultra-progress-ring { transform:rotate(-90deg); transform-origin:center; stroke-dasharray:402; stroke-dashoffset:402; stroke-linecap:round; }
`;
function PaymentPhoneMockup({
  metricValue = 99,
  metricLabel = "Aprovação em %",
  animate = true,
  className
}) {
  const wrapperRef = reactExports.useRef(null);
  const mockupRef = reactExports.useRef(null);
  reactExports.useEffect(() => {
    if (!animate || !wrapperRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsapWithCSS.context(() => {
      gsapWithCSS.fromTo(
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
          duration: 2.2
        }
      );
      gsapWithCSS.fromTo(
        ".ultra-phone-widget",
        { y: 40, autoAlpha: 0, scale: 0.95 },
        { y: 0, autoAlpha: 1, scale: 1, stagger: 0.15, duration: 1.4, delay: 0.5 }
      );
      gsapWithCSS.to(".ultra-progress-ring", { strokeDashoffset: 44, duration: 2, delay: 0.8 });
      gsapWithCSS.to(".ultra-counter-val", {
        innerHTML: metricValue,
        snap: { innerHTML: 1 },
        duration: 2,
        ease: "expo.out",
        delay: 0.8
      });
      gsapWithCSS.fromTo(
        ".ultra-floating",
        { y: 80, autoAlpha: 0, scale: 0.7 },
        { y: 0, autoAlpha: 1, scale: 1, stagger: 0.2, duration: 1.4, delay: 1 }
      );
    }, wrapperRef.current);
    return () => ctx.revert();
  }, [animate, metricValue]);
  reactExports.useEffect(() => {
    const handleMouseMove = (event) => {
      const mockup = mockupRef.current;
      if (!mockup) return;
      gsapWithCSS.to(mockup, {
        rotationY: (event.clientX / window.innerWidth - 0.5) * 18,
        rotationX: -(event.clientY / window.innerHeight - 0.5) * 18,
        ease: "power3.out",
        duration: 1.2
      });
    };
    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, []);
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { ref: wrapperRef, className, children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("style", { children: INJECTED_STYLES }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "ultra-mockup-wrapper relative z-20 mx-auto", style: { perspective: "1200px" }, children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs(
        "div",
        {
          ref: mockupRef,
          className: "ultra-iphone-bezel relative h-[590px] w-[286px] rounded-[48px] p-[10px]",
          children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "ultra-hardware-btn absolute -left-1 top-28 h-16 w-1 rounded-l" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "ultra-hardware-btn absolute -right-1 top-36 h-20 w-1 rounded-r" }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative h-full overflow-hidden rounded-[39px] bg-lp-surface-deep px-5 pb-6 pt-12", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "absolute left-1/2 top-4 h-6 w-24 -translate-x-1/2 rounded-full bg-lp-surface" }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "ultra-screen-glare pointer-events-none absolute inset-0 z-30" }),
              /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between", children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs uppercase tracking-[0.24em] text-lp-muted", children: "LaranjaPay" }),
                /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "rounded-full bg-lp-orange-light/15 px-2 py-0.5 text-[10px] font-medium text-lp-orange-light", children: "Online" })
              ] }),
              /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "ultra-phone-widget relative mx-auto mt-8 flex h-44 w-44 items-center justify-center", children: [
                /* @__PURE__ */ jsxRuntimeExports.jsxs("svg", { viewBox: "0 0 150 150", className: "absolute inset-0 h-full w-full", "aria-hidden": "true", children: [
                  /* @__PURE__ */ jsxRuntimeExports.jsx(
                    "circle",
                    {
                      cx: "75",
                      cy: "75",
                      r: "64",
                      fill: "none",
                      stroke: "color-mix(in oklab,var(--color-lp-orange-light) 14%,transparent)",
                      strokeWidth: "7"
                    }
                  ),
                  /* @__PURE__ */ jsxRuntimeExports.jsx(
                    "circle",
                    {
                      className: "ultra-progress-ring",
                      cx: "75",
                      cy: "75",
                      r: "64",
                      fill: "none",
                      stroke: "var(--color-lp-orange-light)",
                      strokeWidth: "7"
                    }
                  )
                ] }),
                /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "text-center text-lp-foreground", children: [
                  /* @__PURE__ */ jsxRuntimeExports.jsx("strong", { className: "ultra-counter-val block text-5xl font-light", children: "0" }),
                  /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "mt-1 block text-xs text-lp-muted", children: metricLabel })
                ] })
              ] }),
              /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "ultra-phone-widget ultra-widget-depth mt-8 rounded-2xl p-4", children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-xs text-lp-muted", children: "Saldo disponível" }),
                /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-lg font-semibold text-lp-foreground", children: "R$ 48.720,00" }),
                /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-0.5 text-xs text-lp-orange-light", children: "+18% hoje" })
              ] }),
              /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "ultra-phone-widget ultra-widget-depth mt-3 flex items-center gap-3 rounded-2xl p-4", children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-9 w-9 place-items-center rounded-full bg-lp-orange-light/15 text-lp-orange-light", children: "↓" }),
                /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
                  /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-lp-foreground", children: "Pix recebido · agora" }),
                  /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-lp-muted", children: "Líquido R$ 979,50" })
                ] })
              ] })
            ] })
          ]
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "ultra-floating ultra-floating-badge absolute -right-10 top-20 rounded-2xl px-5 py-4 md:-right-24", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-[#5b6478]", children: "Pagamento aprovado" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-xl font-semibold text-[#0b1020]", children: "R$ 2.490,00" })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "ultra-floating ultra-floating-badge absolute -left-8 bottom-24 rounded-2xl px-5 py-4 md:-left-24", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-[#5b6478]", children: "Liquidação" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-sm font-semibold text-[#0b1020]", children: "Disponível na hora ✓" })
      ] })
    ] })
  ] });
}
function Reveal({ children, className = "", delay = 0, as }) {
  const ref = reactExports.useRef(null);
  const [visible, setVisible] = reactExports.useState(false);
  const Tag = as ?? "div";
  reactExports.useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVisible(true);
      return;
    }
    const reveal = () => {
      const rect = node.getBoundingClientRect();
      const vh = window.innerHeight || document.documentElement.clientHeight;
      if (rect.top < vh * 0.9) {
        setVisible(true);
        window.removeEventListener("scroll", reveal);
        window.removeEventListener("resize", reveal);
        return true;
      }
      return false;
    };
    if (reveal()) return;
    window.addEventListener("scroll", reveal, { passive: true });
    window.addEventListener("resize", reveal);
    return () => {
      window.removeEventListener("scroll", reveal);
      window.removeEventListener("resize", reveal);
    };
  }, []);
  return /* @__PURE__ */ jsxRuntimeExports.jsx(
    Tag,
    {
      ref,
      style: { transitionDelay: `${delay}ms` },
      className: `transition-all duration-700 ease-out ${visible ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"} ${className}`,
      children
    }
  );
}
function Logo() {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("a", { href: "#top", className: "flex items-center gap-2.5", children: /* @__PURE__ */ jsxRuntimeExports.jsx(
    "img",
    {
      src: laranjaPayLogo,
      alt: "LaranjaPay",
      className: "h-12 w-auto",
      loading: "eager"
    }
  ) });
}
const NAV_LINKS = [
  { href: "#recursos", label: "Recursos" },
  { href: "#como-funciona", label: "Como funciona" },
  { href: "#api", label: "API" },
  { href: "#seguranca", label: "Segurança" }
];
const NAV_ITEMS = [
  { name: "Recursos", url: "#recursos", icon: LayoutGrid },
  { name: "Fluxo", url: "#como-funciona", icon: Workflow },
  { name: "API", url: "#api", icon: CodeXml },
  { name: "Segurança", url: "#seguranca", icon: ShieldCheck }
];
function ThemeToggle() {
  const { dark, toggle } = useTheme();
  return /* @__PURE__ */ jsxRuntimeExports.jsx(
    "button",
    {
      onClick: toggle,
      "aria-label": "Alternar tema",
      className: "grid h-10 w-10 place-items-center rounded-full border border-border text-foreground/80 transition-colors hover:bg-muted hover:text-foreground",
      children: dark ? /* @__PURE__ */ jsxRuntimeExports.jsx(Sun, { className: "h-5 w-5" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Moon, { className: "h-5 w-5" })
    }
  );
}
function Navbar() {
  const [scrolled, setScrolled] = reactExports.useState(false);
  const [open, setOpen] = reactExports.useState(false);
  reactExports.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(
    "header",
    {
      className: `fixed inset-x-0 top-0 z-50 transition-all duration-300 ${scrolled ? "border-b border-border/70 bg-background/80 backdrop-blur-xl" : "bg-transparent"}`,
      children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("nav", { className: "mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(Logo, {}),
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "hidden md:block", children: /* @__PURE__ */ jsxRuntimeExports.jsx(NavBar, { items: NAV_ITEMS }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "hidden items-center gap-3 md:flex", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(ThemeToggle, {}),
            /* @__PURE__ */ jsxRuntimeExports.jsx(
              Link,
              {
                to: "/auth",
                className: "text-sm font-medium text-foreground/80 transition-colors hover:text-foreground",
                children: "Entrar"
              }
            ),
            /* @__PURE__ */ jsxRuntimeExports.jsxs(
              Link,
              {
                to: "/auth",
                className: "inline-flex items-center gap-1.5 rounded-full bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition-transform hover:scale-[1.03]",
                children: [
                  "Criar conta ",
                  /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowRight, { className: "h-4 w-4" })
                ]
              }
            )
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2 md:hidden", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(ThemeToggle, {}),
            /* @__PURE__ */ jsxRuntimeExports.jsx(
              "button",
              {
                className: "grid h-10 w-10 place-items-center rounded-lg border border-border text-foreground",
                onClick: () => setOpen((v) => !v),
                "aria-label": "Menu",
                children: open ? /* @__PURE__ */ jsxRuntimeExports.jsx(X, { className: "h-5 w-5" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Menu, { className: "h-5 w-5" })
              }
            )
          ] })
        ] }),
        open && /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "border-t border-border bg-background/95 px-5 py-4 backdrop-blur-xl md:hidden", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col gap-1", children: [
          NAV_LINKS.map((l) => /* @__PURE__ */ jsxRuntimeExports.jsx(
            "a",
            {
              href: l.href,
              onClick: () => setOpen(false),
              className: "rounded-lg px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted",
              children: l.label
            },
            l.href
          )),
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            Link,
            {
              to: "/auth",
              onClick: () => setOpen(false),
              className: "mt-2 inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground",
              children: "Criar conta grátis"
            }
          )
        ] }) })
      ]
    }
  );
}
function Hero() {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { id: "top", className: "relative overflow-hidden bg-gradient-hero pt-32 pb-20 md:pt-40", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute -right-24 top-24 h-72 w-72 rounded-full bg-lp-orange-light/20 blur-3xl" }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-[1.05fr_0.95fr]", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Reveal, { children: /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "inline-flex items-center gap-2 rounded-full border border-border bg-card/70 px-3.5 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "h-1.5 w-1.5 rounded-full bg-lp-orange-light" }),
          "Gateway de pagamentos PIX"
        ] }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Reveal, { delay: 80, children: /* @__PURE__ */ jsxRuntimeExports.jsxs("h1", { className: "mt-5 text-4xl font-bold leading-[1.05] tracking-tight text-foreground sm:text-5xl lg:text-6xl", children: [
          "Receba e envie ",
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-gradient-brand", children: "PIX" }),
          " com taxa única e liquidação instantânea."
        ] }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Reveal, { delay: 160, children: /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-6 max-w-xl text-lg text-muted-foreground", children: "Carteira custodial, cobrança com QR Code, saques protegidos por chave de segurança e uma API de revenda pronta para integrar. Tudo em um painel claro e simples." }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Reveal, { delay: 240, children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-8 flex flex-col gap-3 sm:flex-row", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs(
            "a",
            {
              href: "#cta",
              className: "inline-flex items-center justify-center gap-2 rounded-full bg-gradient-brand px-7 py-3.5 text-base font-semibold text-primary-foreground shadow-elevated transition-transform hover:scale-[1.03]",
              children: [
                "Começar agora ",
                /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowRight, { className: "h-5 w-5" })
              ]
            }
          ),
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            "a",
            {
              href: "#como-funciona",
              className: "inline-flex items-center justify-center gap-2 rounded-full border border-border bg-card px-7 py-3.5 text-base font-semibold text-foreground transition-colors hover:bg-muted",
              children: "Ver como funciona"
            }
          )
        ] }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Reveal, { delay: 320, children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-9 flex flex-wrap items-center gap-x-7 gap-y-3 text-sm text-muted-foreground", children: ["KYC com selfie e liveness", "Sem mensalidade", "Liquidação na hora"].map((t) => /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "inline-flex items-center gap-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(CircleCheck, { className: "h-4 w-4 text-lp-orange-light" }),
          " ",
          t
        ] }, t)) }) })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative flex justify-center lg:justify-end", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute inset-0 -z-10 rounded-full bg-lp-orange-light/10 blur-3xl" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(PaymentPhoneMockup, { metricValue: 99, metricLabel: "Aprovação em %" })
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Marquee, {})
  ] });
}
function Marquee() {
  const items = [
    "Liquidação D+0",
    "QR Code dinâmico",
    "Copia e cola",
    "Webhooks",
    "Chaves de API",
    "Extrato exportável",
    "Limites diários",
    "Contatos e favoritos"
  ];
  const loop = [...items, ...items];
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "relative mt-16 overflow-hidden border-y border-border/60 bg-card/40 py-4", children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex w-max animate-marquee gap-10 px-5", children: loop.map((item, i) => /* @__PURE__ */ jsxRuntimeExports.jsxs(
    "span",
    {
      className: "flex shrink-0 items-center gap-2 text-sm font-medium text-muted-foreground",
      children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "h-1.5 w-1.5 rounded-full bg-lp-orange-light" }),
        item
      ]
    },
    i
  )) }) });
}
function Stats() {
  const stats = [
    { value: "99,9%", label: "Aprovação de PIX" },
    { value: "< 5s", label: "Para liquidar" },
    { value: "2% + R$0,50", label: "Taxa única transparente" },
    { value: "24/7", label: "Recebimento ininterrupto" }
  ];
  return /* @__PURE__ */ jsxRuntimeExports.jsx("section", { className: "mx-auto max-w-6xl px-5 py-16", children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-border bg-border shadow-soft md:grid-cols-4", children: stats.map((s, i) => /* @__PURE__ */ jsxRuntimeExports.jsxs(Reveal, { delay: i * 80, className: "bg-card p-6 text-center md:p-8", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-3xl font-bold text-gradient-brand md:text-4xl", children: s.value }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-2 text-sm text-muted-foreground", children: s.label })
  ] }, s.label)) }) });
}
const FEATURES = [
  {
    icon: QrCode,
    title: "Receber PIX",
    desc: "Cobrança com QR Code e copia-e-cola. Escolha valor de face ou líquido desejado — o gross-up é calculado para você."
  },
  {
    icon: Send,
    title: "Enviar e sacar",
    desc: "Fluxo único de envio com chave de segurança de 6 dígitos. Sacar é enviar para a sua própria chave."
  },
  {
    icon: ReceiptText,
    title: "Extrato completo",
    desc: "Bruto, taxa e líquido de cada transação, com filtros, comprovante e exportação em poucos cliques."
  },
  {
    icon: ChartColumn,
    title: "Relatórios visuais",
    desc: "Gráficos de volume, total de taxas pagas e evolução do saldo para acompanhar o seu negócio."
  },
  {
    icon: CodeXml,
    title: "API de revenda",
    desc: "Chaves de API e webhooks para integrar pagamentos no seu próprio produto, de forma programática."
  },
  {
    icon: Users,
    title: "Contatos e limites",
    desc: "Favoritos para envios recorrentes e limites diários ajustáveis para mais controle e segurança."
  }
];
function Features() {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { id: "recursos", className: "mx-auto max-w-6xl px-5 py-20", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs(Reveal, { className: "mx-auto max-w-2xl text-center", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-sm font-semibold uppercase tracking-wider text-lp-orange", children: "Recursos" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "mt-3 text-3xl font-bold tracking-tight text-foreground md:text-4xl", children: "Tudo que você precisa para movimentar dinheiro" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-4 text-muted-foreground", children: "Uma plataforma completa de PIX com a clareza de um app de banco e o poder de uma API." })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3", children: FEATURES.map((f, i) => /* @__PURE__ */ jsxRuntimeExports.jsx(Reveal, { delay: i % 3 * 90, children: /* @__PURE__ */ jsxRuntimeExports.jsxs("article", { className: "group h-full rounded-3xl border border-border bg-card p-7 shadow-soft transition-all duration-300 hover:-translate-y-1.5 hover:border-lp-orange-light/40 hover:shadow-elevated", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-12 w-12 place-items-center rounded-2xl bg-gradient-brand text-primary-foreground shadow-soft transition-transform group-hover:scale-110", children: /* @__PURE__ */ jsxRuntimeExports.jsx(f.icon, { className: "h-6 w-6" }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "mt-5 text-lg font-semibold text-foreground", children: f.title }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-2 text-sm leading-relaxed text-muted-foreground", children: f.desc })
    ] }) }, f.title)) })
  ] });
}
const STEPS = [
  {
    icon: FingerprintPattern,
    title: "Cadastre-se com KYC",
    desc: "Crie sua conta e valide com documento, selfie e liveness. Aprovação rápida e segura."
  },
  {
    icon: Wallet,
    title: "Receba seus PIX",
    desc: "Gere uma cobrança com QR Code. O valor líquido cai direto no seu saldo custodial."
  },
  {
    icon: Send,
    title: "Envie quando quiser",
    desc: "Saque ou pague com a chave de segurança. Débito atômico garante saldo sempre correto."
  }
];
function HowItWorks() {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(
    "section",
    {
      id: "como-funciona",
      className: "relative isolate overflow-hidden bg-[#111111] py-24",
      children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute -left-40 -top-40 h-96 w-96 rounded-full bg-lp-orange-light/10 blur-[120px]" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-lp-orange-light/[0.06] blur-[120px]" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative mx-auto max-w-6xl px-5", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs(Reveal, { className: "mx-auto max-w-2xl text-center", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "inline-block rounded-full border border-lp-orange-light/20 bg-lp-orange-light/10 px-4 py-1.5 text-xs font-extrabold uppercase tracking-widest text-lp-orange-light", children: "Como funciona" }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs("h2", { className: "mt-4 text-3xl font-extrabold tracking-tight text-white md:text-5xl", children: [
              "Em três passos você já está",
              " ",
              /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-lp-orange-light", children: "operando" })
            ] })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative mt-16", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "absolute left-0 top-8 hidden h-px w-full -translate-y-4 bg-gradient-to-r from-transparent via-lp-orange-light/30 to-transparent md:block" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "relative z-10 grid gap-8 md:grid-cols-3", children: STEPS.map((s, i) => /* @__PURE__ */ jsxRuntimeExports.jsx(Reveal, { delay: i * 120, children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "group relative flex h-full flex-col items-center", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mb-6 grid h-16 w-16 place-items-center rounded-2xl bg-lp-orange text-white shadow-[0_0_30px_rgba(226,90,18,0.4)] transition-all duration-500 group-hover:-translate-y-1 group-hover:shadow-[0_0_50px_rgba(226,90,18,0.6)]", children: /* @__PURE__ */ jsxRuntimeExports.jsx(s.icon, { className: "h-8 w-8" }) }),
              /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "h-full w-full rounded-[2rem] border border-white/10 bg-white/5 p-8 text-center backdrop-blur-xl transition-all duration-500 hover:bg-white/[0.08]", children: [
                /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "mb-4 block text-[10px] font-black uppercase tracking-[0.2em] text-lp-orange-light/60", children: [
                  "Passo ",
                  i + 1
                ] }),
                /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "mb-3 text-xl font-bold text-white", children: s.title }),
                /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm leading-relaxed text-slate-400", children: s.desc })
              ] })
            ] }) }, s.title)) })
          ] })
        ] })
      ]
    }
  );
}
function GlobalTransfers() {
  const highlights = [
    { value: "< 10s", label: "Para chegar do outro lado do mundo" },
    { value: "150+", label: "Países alcançados" },
    { value: "24/7", label: "Disponível dia e noite" }
  ];
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { id: "global", className: "relative isolate overflow-hidden py-20", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "absolute inset-0 -z-10 bg-lp-tint" }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-[0.95fr_1.05fr]", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs(Reveal, { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-sm font-semibold uppercase tracking-wider text-lp-orange", children: "Alcance global" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("h2", { className: "mt-3 text-3xl font-bold tracking-tight text-foreground md:text-4xl", children: [
          "Transferências rápidas para qualquer lugar do mundo em",
          " ",
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-gradient-brand", children: "segundos" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-4 max-w-xl text-muted-foreground", children: "Envie e receba dinheiro sem fronteiras. A LaranjaPay conecta sua conta a uma rede global para liquidar pagamentos quase instantaneamente, onde quer que o destino esteja." }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-8 grid grid-cols-3 gap-4", children: highlights.map((h) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "rounded-2xl border border-border bg-card p-4 shadow-soft", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-2xl font-bold text-gradient-brand", children: h.value }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-xs leading-snug text-muted-foreground", children: h.label })
        ] }, h.label)) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-8", children: /* @__PURE__ */ jsxRuntimeExports.jsxs(
          "a",
          {
            href: "#cta",
            className: "inline-flex items-center justify-center gap-2 rounded-full bg-gradient-brand px-7 py-3.5 text-base font-semibold text-primary-foreground shadow-elevated transition-transform hover:scale-[1.03]",
            children: [
              "Enviar pelo mundo ",
              /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowRight, { className: "h-5 w-5" })
            ]
          }
        ) })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(Reveal, { delay: 120, className: "relative flex justify-center", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute inset-0 -z-10 rounded-full bg-lp-orange-light/10 blur-3xl" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative aspect-square w-full max-w-[480px]", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(Component, { className: "absolute inset-0" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-border bg-background/70 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur", children: "Arraste para girar o globo" })
        ] })
      ] })
    ] })
  ] });
}
function ApiSection() {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("section", { id: "api", className: "mx-auto max-w-6xl px-5 py-20", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid items-center gap-12 lg:grid-cols-2", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs(Reveal, { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-sm font-semibold uppercase tracking-wider text-lp-orange", children: "Para desenvolvedores" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "mt-3 text-3xl font-bold tracking-tight text-foreground md:text-4xl", children: "Uma API de revenda feita para escalar" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-4 text-muted-foreground", children: "Integre pagamentos PIX no seu produto com chaves de API, cobranças e webhooks idempotentes. A complexidade do PSP fica invisível — você só vê a sua marca." }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("ul", { className: "mt-7 space-y-4", children: [
        { icon: KeyRound, t: "Chaves de API", d: "Crie e revogue credenciais com escopos." },
        { icon: Webhook, t: "Webhooks confiáveis", d: "Eventos de pagamento entregues com retries." },
        { icon: Zap, t: "Cobranças instantâneas", d: "Gere QR Codes via endpoint em milissegundos." }
      ].map((item) => /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "flex items-start gap-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent text-lp-orange", children: /* @__PURE__ */ jsxRuntimeExports.jsx(item.icon, { className: "h-5 w-5" }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "font-semibold text-foreground", children: item.t }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-muted-foreground", children: item.d })
        ] })
      ] }, item.t)) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-8 flex items-center gap-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs(
          Link,
          {
            to: "/docs",
            className: "inline-flex items-center gap-2 rounded-full bg-gradient-brand px-6 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition-transform hover:scale-[1.03]",
            children: [
              "Ver documentação ",
              /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowRight, { className: "h-4 w-4" })
            ]
          }
        ),
        /* @__PURE__ */ jsxRuntimeExports.jsxs(
          "a",
          {
            href: "https://api.laranja.site/v2/oauth/token",
            target: "_blank",
            rel: "noopener noreferrer",
            className: "inline-flex items-center gap-1.5 rounded-full border border-border px-5 py-2.5 text-sm font-medium text-foreground/70 transition-colors hover:border-lp-orange/50 hover:text-lp-orange",
            children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx(CodeXml, { className: "h-3.5 w-3.5" }),
              "api.laranja.site"
            ]
          }
        )
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Reveal, { delay: 120, children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "overflow-hidden rounded-3xl border border-border bg-lp-surface-deep shadow-elevated", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2 border-b border-white/10 px-5 py-3.5", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "h-3 w-3 rounded-full bg-red-400/80" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "h-3 w-3 rounded-full bg-yellow-400/80" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "h-3 w-3 rounded-full bg-lp-orange-light" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "ml-3 text-xs text-lp-muted", children: "criar-cobranca.sh" })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("pre", { className: "overflow-x-auto px-5 py-5 text-[13px] leading-relaxed", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("code", { className: "font-mono text-lp-foreground", children: [
        `curl -X POST https://api.laranja.site/v1/charges \\
  -H "Authorization: Bearer `,
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-lp-orange-light", children: "sk_live_•••" }),
        `" \\
  -H "Content-Type: application/json" \\
  -d '{
    `,
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-lp-orange-light", children: '"amount_cents"' }),
        `: 100000,
    `,
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-lp-orange-light", children: '"mode"' }),
        `: "net",
    `,
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-lp-orange-light", children: '"description"' }),
        `: "Pedido #1042"
  }'

`,
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-lp-muted", children: `# 201 Created` }),
        `
{
  `,
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-lp-orange-light", children: '"id"' }),
        `: "chg_8Kd2",
  `,
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-lp-orange-light", children: '"status"' }),
        `: "pending_payment",
  `,
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-lp-orange-light", children: '"qr_code"' }),
        `: "00020126..."
}`
      ] }) })
    ] }) })
  ] }) });
}
const SECURITY = [
  {
    icon: Lock,
    title: "Saldo sempre íntegro",
    desc: "Débito atômico com trava e constraint de não-negatividade: é impossível sacar mais do que você tem."
  },
  {
    icon: ShieldCheck,
    title: "Sem depósito duplicado",
    desc: "Webhooks processados de forma idempotente — cada pagamento é creditado uma única vez."
  },
  {
    icon: KeyRound,
    title: "Chave de segurança",
    desc: "Todo envio exige um PIN de 6 dígitos, separado da senha de login."
  },
  {
    icon: FingerprintPattern,
    title: "Isolamento total",
    desc: "Cada conta acessa apenas os próprios dados e saldo, com autorização server-side."
  }
];
function Security() {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { id: "seguranca", className: "relative isolate overflow-hidden py-20", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "absolute inset-0 -z-10 bg-gradient-brand opacity-[0.97]" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute -left-20 bottom-0 h-72 w-72 rounded-full bg-white/10 blur-3xl" }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mx-auto max-w-6xl px-5", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs(Reveal, { className: "mx-auto max-w-2xl text-center", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-sm font-semibold uppercase tracking-wider text-primary-foreground/70", children: "Segurança financeira" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "mt-3 text-3xl font-bold tracking-tight text-primary-foreground md:text-4xl", children: "Garantias que protegem cada centavo" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-4 text-primary-foreground/80", children: "Todo valor é tratado em centavos inteiros e toda decisão financeira acontece no backend." })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4", children: SECURITY.map((s, i) => /* @__PURE__ */ jsxRuntimeExports.jsx(Reveal, { delay: i % 4 * 80, children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "h-full rounded-3xl border border-white/15 bg-white/10 p-6 backdrop-blur-sm", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "grid h-11 w-11 place-items-center rounded-2xl bg-white/15 text-primary-foreground", children: /* @__PURE__ */ jsxRuntimeExports.jsx(s.icon, { className: "h-5 w-5" }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "mt-4 font-semibold text-primary-foreground", children: s.title }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-2 text-sm text-primary-foreground/80", children: s.desc })
      ] }) }, s.title)) })
    ] })
  ] });
}
const ROTATING_NAMES = [
  "Empresa Solar Ltda",
  "JK Comercio Digital",
  "MR Payments Brasil",
  "Alfa Serviços ME",
  "Nova Era Solutions",
  "BS Tech Group",
  "Prime Commerce",
  "Delta Fintechs"
];
function QRCodeVisual({ seed }) {
  const SIZE = 21;
  const lcg = (s) => {
    let x = s * 1664525 + 1013904223 >>> 0;
    return () => {
      x = x * 1664525 + 1013904223 >>> 0;
      return x / 4294967295;
    };
  };
  const rand = lcg(seed * 9973 + 1234);
  const finder = (r, c) => {
    if (r === 0 || r === 6 || c === 0 || c === 6) return true;
    if (r === 1 || r === 5 || c === 1 || c === 5) return false;
    return true;
  };
  const cells = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const inTL = r < 7 && c < 7;
      const inTR = r < 7 && c >= SIZE - 7;
      const inBL = r >= SIZE - 7 && c < 7;
      let dark = false;
      if (inTL) dark = finder(r, c);
      else if (inTR) dark = finder(r, c - (SIZE - 7));
      else if (inBL) dark = finder(r - (SIZE - 7), c);
      else if (r === 6 || c === 6) dark = (r + c) % 2 === 0;
      else if (r < 8 && c < 8 || r < 8 && c >= SIZE - 8 || r >= SIZE - 8 && c < 8) dark = false;
      else dark = rand() > 0.48;
      cells.push({ r, c, dark });
    }
  }
  const M = 4;
  const PAD = 4;
  const total = SIZE * M + PAD * 2;
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("svg", { viewBox: `0 0 ${total} ${total}`, xmlns: "http://www.w3.org/2000/svg", className: "w-full h-full", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("rect", { width: total, height: total, fill: "white" }),
    cells.filter((x) => x.dark).map(({ r, c }) => /* @__PURE__ */ jsxRuntimeExports.jsx(
      "rect",
      {
        x: c * M + PAD,
        y: r * M + PAD,
        width: M - 0.5,
        height: M - 0.5,
        rx: 0.4,
        fill: "#0d0d0d"
      },
      `${r}-${c}`
    ))
  ] });
}
function AnonymitySection() {
  const [nameIndex, setNameIndex] = reactExports.useState(0);
  const canvasRef = reactExports.useRef(null);
  reactExports.useEffect(() => {
    const t = setInterval(() => setNameIndex((i) => (i + 1) % ROTATING_NAMES.length), 2200);
    return () => clearInterval(t);
  }, []);
  reactExports.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;
    let frame = 0;
    let animId = 0;
    const S = 512;
    canvas.width = S;
    canvas.height = S;
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    const draw = () => {
      const img = ctx.createImageData(S, S);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const v = Math.random() * 255;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 12;
      }
      ctx.putImageData(img, 0, 0);
    };
    const loop = () => {
      if (frame % 3 === 0) draw();
      frame++;
      animId = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(animId);
  }, []);
  const currentName = ROTATING_NAMES[nameIndex];
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { className: "relative overflow-hidden bg-[#080808] py-24 md:py-32", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(
      "canvas",
      {
        ref: canvasRef,
        className: "pointer-events-none absolute inset-0 opacity-60",
        style: { imageRendering: "pixelated", objectFit: "cover" }
      }
    ),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 h-[500px] w-[700px] rounded-full bg-[#E25A12] opacity-[0.07] blur-[100px]" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute -top-32 -left-32 h-[400px] w-[400px] rounded-full bg-[#E25A12] opacity-[0.04] blur-[80px]" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(
      "div",
      {
        className: "pointer-events-none absolute inset-0 opacity-[0.04]",
        style: {
          backgroundImage: "linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)",
          backgroundSize: "40px 40px"
        }
      }
    ),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative mx-auto max-w-6xl px-5", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex justify-center mb-12", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "inline-flex items-center gap-2 rounded-full border border-[#E25A12]/30 bg-[#E25A12]/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-[#E25A12]", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "h-1.5 w-1.5 rounded-full bg-[#E25A12] animate-pulse" }),
        "Privacidade por design"
      ] }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid items-center gap-12 lg:grid-cols-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("h2", { className: "text-5xl font-black leading-[1.05] tracking-tight text-white md:text-6xl lg:text-7xl", children: [
            "Seu nome",
            " ",
            /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "relative", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-[#E25A12]", children: "nunca" }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "pointer-events-none absolute left-0 top-1/2 h-[3px] w-full -translate-y-1/2 bg-[#E25A12]/40 rotate-[-2deg]" })
            ] }),
            " ",
            "aparece."
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "mt-6 max-w-lg text-lg text-white/50 leading-relaxed", children: [
            "Quando seu cliente escaneia o QR Code, ele vê",
            " ",
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-white/80 font-medium", children: "um nome diferente" }),
            " ",
            "— nunca o seu. Rotacionamos automaticamente entre aliases verificados para proteger sua identidade."
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-8 rounded-2xl border border-white/8 bg-white/[0.03] p-5 backdrop-blur-sm", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-white/30 uppercase tracking-widest mb-3", children: "O pagador vê →" }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-3", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "h-2 w-2 rounded-full bg-emerald-400 animate-pulse" }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "h-8 flex items-center", children: /* @__PURE__ */ jsxRuntimeExports.jsx(AnimatePresence, { mode: "wait", children: /* @__PURE__ */ jsxRuntimeExports.jsx(
                motion.span,
                {
                  initial: { opacity: 0, x: 12, filter: "blur(6px)" },
                  animate: { opacity: 1, x: 0, filter: "blur(0px)" },
                  exit: { opacity: 0, x: -12, filter: "blur(6px)" },
                  transition: { duration: 0.35, ease: "easeOut" },
                  className: "text-xl font-bold text-white font-mono",
                  children: currentName
                },
                currentName
              ) }) })
            ] }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-3 text-xs text-white/25", children: "≠ seu nome real na conta" })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-8 flex flex-wrap gap-3", children: [
            "Aliases rotacionados",
            "Zero rastreabilidade",
            "Nome protegido 24/7",
            "Sem exposição pessoal"
          ].map((f) => /* @__PURE__ */ jsxRuntimeExports.jsxs(
            "span",
            {
              className: "inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-white/60",
              children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "h-1 w-1 rounded-full bg-[#E25A12]" }),
                f
              ]
            },
            f
          )) })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex items-center justify-center lg:justify-end", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "absolute -inset-10 rounded-3xl bg-[#E25A12]/8 blur-3xl" }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative w-72 rounded-3xl border border-white/10 bg-[#111] px-8 py-8 shadow-2xl", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-center text-[10px] font-medium uppercase tracking-widest text-white/25 mb-6", children: "Pagamento PIX" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mx-auto mb-6 h-52 w-52 rounded-2xl bg-white p-3 shadow-lg overflow-hidden", children: /* @__PURE__ */ jsxRuntimeExports.jsx(AnimatePresence, { mode: "wait", children: /* @__PURE__ */ jsxRuntimeExports.jsx(
              motion.div,
              {
                initial: { opacity: 0, filter: "blur(6px)" },
                animate: { opacity: 1, filter: "blur(0px)" },
                exit: { opacity: 0, filter: "blur(6px)" },
                transition: { duration: 0.35 },
                className: "h-full w-full",
                children: /* @__PURE__ */ jsxRuntimeExports.jsx(QRCodeVisual, { seed: nameIndex })
              },
              nameIndex
            ) }) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-center text-xs text-white/30 mb-2", children: "Favorecido" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "min-h-[34px] flex items-center justify-center", children: /* @__PURE__ */ jsxRuntimeExports.jsx(AnimatePresence, { mode: "wait", children: /* @__PURE__ */ jsxRuntimeExports.jsx(
              motion.p,
              {
                initial: { opacity: 0, filter: "blur(8px)", y: 6 },
                animate: { opacity: 1, filter: "blur(0px)", y: 0 },
                exit: { opacity: 0, filter: "blur(8px)", y: -6 },
                transition: { duration: 0.4, ease: "easeOut" },
                className: "text-lg font-bold text-white text-center",
                children: currentName
              },
              currentName
            ) }) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mt-4 rounded-full bg-[#E25A12]/15 border border-[#E25A12]/30 px-4 py-2 text-center", children: /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-sm font-bold text-[#E25A12]", children: "R$ 250,00" }) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: "mt-4 w-full rounded-xl bg-[#E25A12] py-2.5 text-xs font-bold text-white", children: "Pagar agora" })
          ] })
        ] }) })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-16 rounded-2xl border border-white/8 bg-white/[0.02] px-6 py-5 backdrop-blur-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-start gap-3", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "mt-0.5 shrink-0 rounded-full bg-[#E25A12]/15 p-1.5", children: /* @__PURE__ */ jsxRuntimeExports.jsx(ShieldCheck, { className: "h-4 w-4 text-[#E25A12]" }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm font-semibold text-white", children: "Como funciona na prática?" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-white/40 mt-0.5", children: "Cada QR Code gerado usa um nome intermediário diferente. Seus clientes pagam normalmente — você recebe na hora, anônimo." })
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs(
          Link,
          {
            to: "/docs",
            className: "shrink-0 inline-flex items-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-white/70 transition-colors hover:border-[#E25A12]/50 hover:text-[#E25A12]",
            children: [
              "Ver documentação ",
              /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowRight, { className: "h-3 w-3" })
            ]
          }
        )
      ] })
    ] })
  ] });
}
function CTA() {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("section", { id: "cta", className: "mx-auto max-w-6xl px-5 py-20", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Reveal, { children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative overflow-hidden rounded-[2rem] border border-border bg-card px-6 py-14 shadow-elevated md:px-12 md:py-16", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-lp-orange-light/20 blur-3xl" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute -bottom-16 -left-16 h-56 w-56 rounded-full bg-lp-orange/10 blur-3xl" }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "text-center lg:text-left", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-3xl font-bold tracking-tight text-foreground md:text-4xl", children: "Comece a receber PIX hoje mesmo" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mx-auto mt-4 max-w-xl text-muted-foreground lg:mx-0", children: "Crie sua conta grátis, conclua o KYC e tenha um gateway de pagamentos completo na palma da mão." }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs(
            Link,
            {
              to: "/auth",
              className: "inline-flex items-center justify-center gap-2 rounded-full bg-gradient-brand px-8 py-3.5 text-base font-semibold text-primary-foreground shadow-elevated transition-transform hover:scale-[1.03]",
              children: [
                "Criar conta grátis ",
                /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowRight, { className: "h-5 w-5" })
              ]
            }
          ),
          /* @__PURE__ */ jsxRuntimeExports.jsx(
            "a",
            {
              href: "#api",
              className: "inline-flex items-center justify-center gap-2 rounded-full border border-border bg-background px-8 py-3.5 text-base font-semibold text-foreground transition-colors hover:bg-muted",
              children: "Falar com vendas"
            }
          )
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex justify-center lg:justify-end", children: /* @__PURE__ */ jsxRuntimeExports.jsx(
        GlassCard,
        {
          title: "LaranjaPay",
          subtitle: "Junte-se a milhares de negócios que já movimentam dinheiro com taxa única e liquidação instantânea.",
          ctaLabel: "Conhecer"
        }
      ) })
    ] })
  ] }) }) });
}
function Footer() {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("footer", { className: "border-t border-border bg-card", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mx-auto max-w-6xl px-5 py-12", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col items-start justify-between gap-8 md:flex-row", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "max-w-xs", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Logo, {}),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-3 text-sm text-muted-foreground", children: "Gateway de pagamentos PIX com taxa única, liquidação instantânea e API de revenda." })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "grid grid-cols-2 gap-10 sm:grid-cols-3", children: [
        { t: "Produto", l: [{ label: "Recursos" }, { label: "API", to: "/docs" }, { label: "Segurança" }, { label: "Preços" }] },
        { t: "Empresa", l: [{ label: "Sobre" }, { label: "Contato" }, { label: "Carreiras" }, { label: "Blog" }] },
        {
          t: "Legal",
          l: [
            { label: "Termos", to: "/termos" },
            { label: "Privacidade", to: "/privacidade" },
            { label: "Compliance" }
          ]
        }
      ].map((col) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm font-semibold text-foreground", children: col.t }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("ul", { className: "mt-3 space-y-2", children: col.l.map((item) => /* @__PURE__ */ jsxRuntimeExports.jsx("li", { children: "to" in item && item.to ? /* @__PURE__ */ jsxRuntimeExports.jsx(
          Link,
          {
            to: item.to,
            className: "text-sm text-muted-foreground transition-colors hover:text-foreground",
            children: item.label
          }
        ) : /* @__PURE__ */ jsxRuntimeExports.jsx("a", { href: "#", className: "text-sm text-muted-foreground transition-colors hover:text-foreground", children: item.label }) }, item.label)) })
      ] }, col.t)) })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-10 flex flex-col items-center justify-between gap-3 border-t border-border pt-6 text-sm text-muted-foreground sm:flex-row", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { children: [
        "© ",
        (/* @__PURE__ */ new Date()).getFullYear(),
        " LaranjaPay. Todos os direitos reservados."
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { children: "Feito com PIX no Brasil 🇧🇷" })
    ] })
  ] }) });
}
function LandingPage() {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-h-screen bg-background", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(Navbar, {}),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("main", { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Hero, {}),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Stats, {}),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Features, {}),
      /* @__PURE__ */ jsxRuntimeExports.jsx(FeatureSections, {}),
      /* @__PURE__ */ jsxRuntimeExports.jsx(HowItWorks, {}),
      /* @__PURE__ */ jsxRuntimeExports.jsx(GlobalTransfers, {}),
      /* @__PURE__ */ jsxRuntimeExports.jsx(ApiSection, {}),
      /* @__PURE__ */ jsxRuntimeExports.jsx(AnonymitySection, {}),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Security, {}),
      /* @__PURE__ */ jsxRuntimeExports.jsx(CTA, {})
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Footer, {})
  ] });
}
function Index() {
  return /* @__PURE__ */ jsxRuntimeExports.jsx(LandingPage, {});
}
export {
  Index as component
};
