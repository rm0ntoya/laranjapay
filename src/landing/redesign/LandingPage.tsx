import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  Bell,
  Check,
  ChevronDown,
  Code2,
  Copy,
  CreditCard,
  FileText,
  Fingerprint,
  GitBranch,
  LayoutDashboard,
  Link2,
  LockKeyhole,
  Menu,
  MessageCircle,
  Plus,
  QrCode,
  ShieldCheck,
  Sparkles,
  Terminal,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { track } from "@/lib/analytics/client";
import { calcularTaxaPublicaFn } from "@/lib/api/cobranca.functions";
import "./landing.css";

const PaymentSculpture = lazy(() => import("./PaymentSculpture"));
const money = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const command = `curl -X POST https://api.laranja.site/api/v2/transactions/cashin \\
  -H "Authorization: Bearer SEU_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"amount": 149.90, "external_id": "pedido-123", "wallet": "principal"}'`;

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="next-brand">
      <img src="/laranjapay-icon.png" width="32" height="32" alt="" />
      {!compact && (
        <span>
          laranja<span className="brand-pay">pay</span>
          <span className="brand-dot">.</span>
        </span>
      )}
    </span>
  );
}

function Signup({
  children = "Criar minha conta",
  section,
  className = "",
}: {
  children?: ReactNode;
  section: string;
  className?: string;
}) {
  return (
    <Link
      to="/auth"
      className={`next-button ${className}`}
      onClick={() => track({ name: "cta_cadastro_click", params: { secao: section } })}
    >
      {children}
      <ArrowUpRight size={17} aria-hidden="true" />
    </Link>
  );
}

function Eyebrow({ children, light = false }: { children: ReactNode; light?: boolean }) {
  return (
    <p className={`next-eyebrow${light ? " is-light" : ""}`}>
      <span />
      {children}
    </p>
  );
}

function Header() {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const closeMenu = () => setOpen(false);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [open]);
  return (
    <header className="next-header">
      <div className="next-container next-nav">
        <a
          className="next-brand-link"
          href="#inicio"
          aria-label="LaranjaPay — início"
          onClick={closeMenu}
        >
          <Brand />
        </a>
        <nav className="next-desktop-links" aria-label="Navegação principal">
          <a href="#recursos">Recursos</a>
          <a href="#integracoes">Integrações</a>
          <a href="#taxas">Taxas</a>
          <Link to="/docs">
            Documentação <ArrowUpRight size={12} />
          </Link>
        </nav>
        <div className="next-nav-actions">
          <Link to="/auth" className="next-login">
            Entrar
          </Link>
          <Signup section="navbar" className="next-button-small">
            Criar conta
          </Signup>
          <button
            ref={toggleRef}
            type="button"
            className="next-menu-toggle"
            aria-label={open ? "Fechar menu" : "Abrir menu"}
            aria-expanded={open}
            aria-controls="next-mobile-nav"
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
      <nav
        id="next-mobile-nav"
        className="next-mobile-nav"
        aria-label="Navegação móvel"
        hidden={!open}
      >
        <a href="#recursos" onClick={closeMenu}>
          Recursos <ArrowUpRight size={18} />
        </a>
        <a href="#integracoes" onClick={closeMenu}>
          Integrações <ArrowUpRight size={18} />
        </a>
        <a href="#taxas" onClick={closeMenu}>
          Taxas <ArrowUpRight size={18} />
        </a>
        <Link to="/docs" onClick={closeMenu}>
          Documentação <ArrowUpRight size={18} />
        </Link>
        <Link to="/auth" onClick={closeMenu}>
          Entrar na minha conta <ArrowUpRight size={18} />
        </Link>
      </nav>
    </header>
  );
}

function Hero() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return (
    <section className="next-hero" id="inicio" aria-labelledby="hero-title">
      <div className="next-hero-grid next-container">
        <div className="next-hero-copy">
          <a className="next-announcement" href="#integracoes">
            <span className="announcement-dot" />
            Seu próximo passo começa aqui <ArrowRight size={14} />
          </a>
          <h1 id="hero-title">
            Seu negócio.
            <br />
            Seu ritmo.
            <br />
            <span>Seu próximo nível.</span>
          </h1>
          <p>
            Pagamentos que acompanham a sua ambição.
            <br className="desktop-break" /> Receba, automatize e cresça com tudo conectado
            <br className="desktop-break" /> em uma única plataforma.
          </p>
          <div className="next-hero-actions">
            <Signup section="hero" />
            <a href="#recursos" className="next-text-link">
              Conhecer a plataforma <ArrowDown size={16} />
            </a>
          </div>
          <div className="next-hero-footnote">
            <ShieldCheck size={15} />
            <span>Pix, cartão e boleto. Do seu jeito.</span>
          </div>
        </div>
        <div
          className="next-hero-art"
          aria-label="Escultura tridimensional laranja com demonstração de recebimento"
        >
          <div className="next-orbit-grid" aria-hidden="true">
            <i />
            <i />
            <i />
            <span className="orbit-cross cross-one">+</span>
            <span className="orbit-cross cross-two">+</span>
          </div>
          <div className="next-sculpture">
            {mounted && (
              <Suspense fallback={<div className="next-sculpture-loading" />}>
                <PaymentSculpture />
              </Suspense>
            )}
          </div>
          <div className="next-art-label">
            <span className="next-live-dot" />
            PRONTO PARA O SEU PRÓXIMO PASSO
          </div>
          <div className="next-payment-float">
            <span className="payment-icon">
              <ArrowDownLeft size={21} />
            </span>
            <div>
              <span>Pagamento recebido</span>
              <strong>
                R$ 1.490,00 <Check size={14} />
              </strong>
            </div>
            <span className="payment-time">via Pix</span>
          </div>
          <div className="next-art-bottom">
            <span>
              FLUXO CONTÍNUO.
              <br />
              NOVAS POSSIBILIDADES.
            </span>
            <span>
              VISUAL ILUSTRATIVO <ArrowUpRight size={13} />
            </span>
          </div>
        </div>
      </div>
      <div className="next-capabilities next-container">
        <p>
          Uma infraestrutura.
          <br />
          <strong>Infinitas possibilidades.</strong>
        </p>
        <div>
          <QrCode />
          <span>Pix</span>
        </div>
        <div>
          <CreditCard />
          <span>Cartão</span>
        </div>
        <div>
          <FileText />
          <span>Boleto</span>
        </div>
        <div>
          <Link2 />
          <span>Link de pagamento</span>
        </div>
        <div>
          <Code2 />
          <span>API & MCP</span>
        </div>
      </div>
    </section>
  );
}

const demoTabs = [
  {
    name: "Receba",
    icon: Wallet,
    title: "A venda acontece. O controle fica com você.",
    text: "Pix, cartão, boleto e links de pagamento. Escolha como cobrar e acompanhe cada etapa em um só lugar.",
    label: "Visão geral",
    value: "R$ 24.850,00",
    caption: "Recebimentos no período",
  },
  {
    name: "Acompanhe",
    icon: LayoutDashboard,
    title: "Toda a operação. Uma visão clara.",
    text: "Entenda suas entradas, consulte o extrato e acompanhe o saldo disponível. Menos planilhas, mais clareza para decidir.",
    label: "Relatórios",
    value: "R$ 18.420,00",
    caption: "Saldo disponível",
  },
  {
    name: "Automatize",
    icon: GitBranch,
    title: "Deixe o trabalho repetitivo com a gente.",
    text: "Conecte cobranças, notificações e fluxos de venda. Sua operação continua, enquanto você cuida do próximo passo.",
    label: "Automações",
    value: "3 fluxos ativos",
    caption: "Sua operação conectada",
  },
];

function ProductDemo() {
  const [active, setActive] = useState(0);
  const current = demoTabs[active];
  return (
    <section className="next-product" id="recursos" aria-labelledby="product-title">
      <div className="next-container">
        <div className="next-section-top">
          <div>
            <Eyebrow>MENOS FRICÇÃO. MAIS POSSIBILIDADES.</Eyebrow>
            <h2 id="product-title">
              Você cuida do negócio.
              <br />
              <span>A gente conecta o resto.</span>
            </h2>
          </div>
          <p>
            Do primeiro pagamento à próxima grande ideia.
            <br />
            Uma plataforma para cada fase da sua operação.
          </p>
        </div>
        <div className="next-product-stage">
          <div className="next-product-description">
            <div className="next-tabs" role="tablist" aria-label="Explore a plataforma">
              {demoTabs.map((item, index) => (
                <button
                  key={item.name}
                  id={`product-tab-${index}`}
                  role="tab"
                  aria-selected={active === index}
                  aria-controls="product-panel"
                  tabIndex={active === index ? 0 : -1}
                  onClick={() => setActive(index)}
                  onKeyDown={(event) => {
                    let next = index;
                    if (event.key === "ArrowRight") next = (index + 1) % 3;
                    else if (event.key === "ArrowLeft") next = (index + 2) % 3;
                    else if (event.key === "Home") next = 0;
                    else if (event.key === "End") next = 2;
                    else return;
                    event.preventDefault();
                    setActive(next);
                    document.getElementById(`product-tab-${next}`)?.focus();
                  }}
                >
                  <item.icon size={16} />
                  {item.name}
                </button>
              ))}
            </div>
            <div
              className="next-product-panel"
              id="product-panel"
              role="tabpanel"
              aria-labelledby={`product-tab-${active}`}
              tabIndex={0}
            >
              <span className="next-step-index">0{active + 1} / 03</span>
              <h3>{current.title}</h3>
              <p>{current.text}</p>
              <Signup section="product" className="next-button-dark">
                Começar agora
              </Signup>
            </div>
            <p className="next-demo-disclaimer">Explore acima. Dados demonstrativos.</p>
          </div>
          <div className="next-dashboard" aria-label={`Demonstração: ${current.label}`}>
            <aside className="demo-sidebar" aria-hidden="true">
              <Brand compact />
              <span className={active === 0 ? "active" : ""}>
                <LayoutDashboard size={17} />
              </span>
              <span className={active === 1 ? "active" : ""}>
                <Wallet size={17} />
              </span>
              <span>
                <Link2 size={17} />
              </span>
              <span className={active === 2 ? "active" : ""}>
                <GitBranch size={17} />
              </span>
              <span className="demo-sidebar-bottom">
                <Fingerprint size={19} />
              </span>
            </aside>
            <div className="demo-main">
              <div className="demo-header">
                <span>
                  {current.label}
                  <ChevronDown size={12} />
                </span>
                <div>
                  <Bell size={14} />
                  <span className="demo-avatar">LP</span>
                </div>
              </div>
              <div className="demo-welcome">
                <div>
                  <span>SEU NEGÓCIO EM MOVIMENTO</span>
                  <h4>Um bom dia para crescer.</h4>
                </div>
                <span className="demo-period">
                  Este mês <ChevronDown size={11} />
                </span>
              </div>
              <div className="demo-balance">
                <div>
                  <span>{current.caption}</span>
                  <strong key={active}>{current.value}</strong>
                  <small>
                    <span className="next-live-dot" />
                    Tudo no seu controle
                  </small>
                </div>
                <div className="demo-small-mark">
                  <Brand compact />
                </div>
              </div>
              {active === 2 ? (
                <div className="demo-flow">
                  <div>
                    <QrCode size={19} />
                    <span>Pagamento confirmado</span>
                    <Check size={14} />
                  </div>
                  <i />
                  <div>
                    <MessageCircle size={19} />
                    <span>Notificação enviada</span>
                    <Check size={14} />
                  </div>
                  <i />
                  <div>
                    <ShieldCheck size={19} />
                    <span>Acesso liberado</span>
                    <Check size={14} />
                  </div>
                </div>
              ) : (
                <>
                  <div className="demo-chart-heading">
                    <span>Movimentação</span>
                    <span>
                      <i />
                      Recebimentos
                    </span>
                  </div>
                  <div className={`demo-chart chart-${active}`} aria-hidden="true">
                    {[
                      28, 40, 32, 55, 44, 62, 46, 72, 60, 85, 74, 95, 82, 108, 98, 130, 117, 147,
                      125, 155, 144, 169, 152, 184,
                    ].map((height, index) => (
                      <i
                        key={index}
                        style={{
                          height: `${height * (active === 1 ? 0.75 : 1)}px`,
                          animationDelay: `${index * 12}ms`,
                        }}
                      />
                    ))}
                  </div>
                  <div className="demo-chart-axis">
                    <span>01 set</span>
                    <span>10 set</span>
                    <span>20 set</span>
                    <span>30 set</span>
                  </div>
                </>
              )}
              <div className="demo-transaction">
                <span className="demo-transaction-icon">
                  <ArrowDownLeft size={18} />
                </span>
                <div>
                  <strong>Pagamento via Pix</strong>
                  <span>Hoje, às 10:42</span>
                </div>
                <div>
                  <strong>+ R$ 149,90</strong>
                  <span className="demo-confirmed">Confirmado</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="next-feature-grid">
          <article className="next-feature">
            <div className="feature-visual visual-payments">
              <div className="mini-checkout">
                <span className="mini-checkout-label">
                  <LockKeyhole size={10} />
                  PAGAMENTO SEGURO
                </span>
                <div className="mini-checkout-value">
                  R$ 149<span>,90</span>
                </div>
                <div className="mini-pay-options">
                  <span>
                    <QrCode size={15} />
                    Pix
                  </span>
                  <span>
                    <CreditCard size={15} />
                    Cartão
                  </span>
                  <span>
                    <FileText size={15} />
                    Boleto
                  </span>
                </div>
              </div>
              <span className="visual-spark">
                <Sparkles size={21} />
              </span>
            </div>
            <div className="feature-copy">
              <span className="feature-number">01 — CONVERSÃO</span>
              <h3>
                Uma experiência que
                <br />
                termina em venda.
              </h3>
              <p>Links de pagamento e checkout para seu cliente escolher como prefere pagar.</p>
              <Link
                to="/auth"
                className="feature-link"
                aria-label="Criar conta para usar links de pagamento"
              >
                <ArrowUpRight size={19} />
              </Link>
            </div>
          </article>
          <article className="next-feature">
            <div className="feature-visual visual-automation">
              <div className="automation-node">
                <QrCode size={21} />
              </div>
              <span className="automation-line" />
              <div className="automation-node automation-brand">
                <Brand compact />
              </div>
              <span className="automation-line" />
              <div className="automation-node">
                <MessageCircle size={21} />
              </div>
              <div className="automation-caption">
                <Check size={11} />
                Pagamento confirmado. Próximo passo, automático.
              </div>
            </div>
            <div className="feature-copy">
              <span className="feature-number">02 — AUTOMAÇÃO</span>
              <h3>
                Sua operação segue.
                <br />
                Mesmo quando você para.
              </h3>
              <p>Bots, webhooks e notificações para conectar cada pagamento ao próximo passo.</p>
              <a
                href="#integracoes"
                className="feature-link"
                aria-label="Explorar automações e integrações"
              >
                <ArrowUpRight size={19} />
              </a>
            </div>
          </article>
          <article className="next-feature">
            <div className="feature-visual visual-security">
              <div className="security-ring">
                <div>
                  <Fingerprint size={55} strokeWidth={1} />
                </div>
              </div>
              <span className="security-chip">
                <ShieldCheck size={12} />
                ACESSO PROTEGIDO
              </span>
            </div>
            <div className="feature-copy">
              <span className="feature-number">03 — CONTROLE</span>
              <h3>
                Seu dinheiro merece
                <br />a sua atenção. E proteção.
              </h3>
              <p>Verificação de conta e recursos de segurança para gerenciar sua operação.</p>
              <Link
                to="/docs"
                className="feature-link"
                aria-label="Ler a documentação de segurança"
              >
                <ArrowUpRight size={19} />
              </Link>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

function Integration() {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  async function copyCode() {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setCopyError(false);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError(true);
    }
  }
  return (
    <section
      className="next-integration next-container"
      id="integracoes"
      aria-labelledby="integration-title"
    >
      <div className="next-integration-grid">
        <div className="integration-copy">
          <Eyebrow light>FEITA PARA CONECTAR</Eyebrow>
          <h2 id="integration-title">
            Sua stack.
            <br />
            Nossa infraestrutura.
            <br />
            <span>Sem complicar.</span>
          </h2>
          <p>
            Da sua primeira integração ao agente de IA.
            <br />
            Uma API para colocar seus pagamentos
            <br className="desktop-break" /> em movimento.
          </p>
          <div className="integration-points">
            <span>
              <Check size={15} />
              API REST e webhooks
            </span>
            <span>
              <Check size={15} />
              Servidor MCP para agentes de IA
            </span>
            <span>
              <Check size={15} />
              Documentação e exemplos de integração
            </span>
          </div>
          <Link className="next-text-link" to="/docs">
            Explorar documentação <ArrowUpRight size={17} />
          </Link>
        </div>
        <div className="next-code-card">
          <div className="code-toolbar">
            <div>
              <span />
              <span />
              <span />
            </div>
            <span>criar-pagamento.sh</span>
            <Terminal size={14} />
          </div>
          <div className="code-request">
            <span>POST</span>/api/v2/transactions/cashin
          </div>
          <pre tabIndex={0} aria-label="Exemplo de requisição para criar cobrança Pix">
            <code>
              <span className="code-muted"># Seu próximo pagamento começa aqui</span>
              {"\n\n"}
              <span className="code-orange">curl</span>
              {" -X POST \\\n  https://api.laranja.site\\\n  /api/v2/transactions/cashin \\\n"}
              <span className="code-muted">{"  -H "}</span>
              <span className="code-green">{'"Authorization: Bearer SEU_TOKEN"'}</span>
              {" \\\n"}
              <span className="code-muted">{"  -H "}</span>
              <span className="code-green">{'"Content-Type: application/json"'}</span>
              {" \\\n  -d '"}
              <span className="code-muted">{"{"}</span>
              {"\n    "}
              <span className="code-green">{'"amount"'}</span>
              {": "}
              <span className="code-orange">149.90</span>
              {",\n    "}
              <span className="code-green">{'"external_id"'}</span>
              {': "pedido-123",\n    '}
              <span className="code-green">{'"wallet"'}</span>
              {': "principal"\n  }\''}
            </code>
          </pre>
          <div className="code-footer">
            <span>
              <i />
              Exemplo · Pix de R$ 149,90
            </span>
            <button type="button" onClick={copyCode}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? "Copiado!" : "Copiar código"}
            </button>
          </div>
          <p className="next-sr-only" role="status">
            {copied ? "Código copiado para a área de transferência." : ""}
          </p>
          {copyError && (
            <p className="code-copy-error" role="alert">
              Não foi possível copiar. Selecione o código acima para copiar manualmente.
            </p>
          )}
        </div>
      </div>
      <div className="next-rise">
        <div className="rise-brand-pair">
          <Brand compact />
          <span>+</span>
          <img src="/assets/rise-logo.png" alt="Rise" width="38" height="38" loading="lazy" />
        </div>
        <div>
          <p>Venda no Telegram. Receba com LaranjaPay.</p>
          <span>A integração com a Rise conecta seu bot, seu checkout e seus pagamentos.</span>
        </div>
        <a href="https://laranja.meusbots.vip" target="_blank" rel="noopener noreferrer">
          Conhecer a integração <ArrowUpRight size={16} />
        </a>
      </div>
    </section>
  );
}

function GettingStarted() {
  return (
    <section className="next-start next-container" id="acao" aria-labelledby="start-title">
      <div className="next-section-top">
        <div>
          <Eyebrow light>DO PRIMEIRO PASSO À PRIMEIRA VENDA</Eyebrow>
          <h2 id="start-title">Começar pode ser simples.</h2>
        </div>
        <Signup section="steps" className="next-button-outline">
          Vamos começar
        </Signup>
      </div>
      <div className="next-steps">
        {[
          {
            n: "01",
            icon: Fingerprint,
            title: "Crie sua conta",
            text: "Cadastre seu negócio e conclua a verificação da conta.",
          },
          {
            n: "02",
            icon: Link2,
            title: "Escolha como receber",
            text: "Crie uma cobrança, compartilhe um link ou conecte sua integração.",
          },
          {
            n: "03",
            icon: ArrowUpRight,
            title: "Acompanhe e cresça",
            text: "Gerencie recebimentos, consulte seu saldo e solicite seus saques.",
          },
        ].map((item) => (
          <article key={item.n}>
            <div className="step-top">
              <span>{item.n}</span>
              <item.icon size={24} strokeWidth={1.5} />
            </div>
            <h3>{item.title}</h3>
            <p>{item.text}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

type FeeResult = Awaited<ReturnType<typeof calcularTaxaPublicaFn>>;
function Fees() {
  const [amount, setAmount] = useState("100,00");
  const [result, setResult] = useState<FeeResult | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error" | "invalid">("idle");
  const request = useRef(0);
  useEffect(
    () => () => {
      request.current += 1;
    },
    [],
  );
  async function calculate(event: React.FormEvent) {
    event.preventDefault();
    const value = Number(amount.replace(/\./g, "").replace(",", "."));
    if (!Number.isFinite(value) || value <= 0 || value > 1_000_000) {
      setState("invalid");
      setResult(null);
      return;
    }
    const id = ++request.current;
    setResult(null);
    setState("loading");
    try {
      const response = await calcularTaxaPublicaFn({
        data: { valorReais: value, feeMode: "absorb" },
      });
      if (request.current === id) {
        setResult(response);
        setState("idle");
      }
    } catch {
      if (request.current === id) setState("error");
    }
  }
  return (
    <section className="next-fees" id="taxas" aria-labelledby="fees-title">
      <div className="next-container next-fees-grid">
        <div>
          <Eyebrow>CLAREZA EM CADA PAGAMENTO</Eyebrow>
          <h2 id="fees-title">
            A conta precisa
            <br />
            <span>fazer sentido.</span>
          </h2>
          <p>
            Veja quanto você recebe antes de cobrar.
            <br />
            Simule a taxa vigente do Pix Principal,
            <br className="desktop-break" /> direto da configuração da plataforma.
          </p>
          <div className="fee-footnote">
            <ShieldCheck size={17} />
            <span>Transparência para planejar seu próximo passo.</span>
          </div>
        </div>
        <form className="next-fee-calculator" onSubmit={calculate}>
          <div className="fee-calculator-heading">
            <span>SIMULE SEU RECEBIMENTO</span>
            <ArrowDownLeft size={20} />
          </div>
          <label htmlFor="next-fee-amount">Quanto você quer cobrar?</label>
          <div className="fee-input-wrap">
            <span>R$</span>
            <input
              id="next-fee-amount"
              inputMode="decimal"
              autoComplete="off"
              maxLength={14}
              value={amount}
              aria-describedby="fee-feedback"
              onChange={(event) => {
                request.current += 1;
                setAmount(event.target.value.replace(/[^\d.,]/g, ""));
                setResult(null);
                setState("idle");
              }}
            />
          </div>
          <div className="fee-presets">
            {[100, 500, 1000].map((value) => (
              <button
                type="button"
                key={value}
                onClick={() => {
                  request.current += 1;
                  setAmount(`${value},00`);
                  setResult(null);
                  setState("idle");
                }}
              >
                {money(value)}
              </button>
            ))}
          </div>
          <button
            type="submit"
            className="next-button next-button-dark"
            disabled={state === "loading"}
          >
            {state === "loading" ? "Consultando taxa…" : "Calcular recebimento"}
            <ArrowRight size={17} />
          </button>
          <div className="fee-result" aria-live="polite" aria-busy={state === "loading"}>
            <div>
              <span>Taxa da operação</span>
              <strong>{result ? money(result.feeReais) : "—"}</strong>
            </div>
            <div>
              <span>Você recebe</span>
              <strong>{result ? money(result.netCreditReais) : "—"}</strong>
            </div>
          </div>
          <p
            id="fee-feedback"
            className={`fee-note${state === "error" || state === "invalid" ? " fee-error" : ""}`}
          >
            {state === "error"
              ? "Não foi possível consultar a taxa agora. Tente novamente."
              : state === "invalid"
                ? "Informe um valor entre R$ 0,01 e R$ 1.000.000,00."
                : "Simulação do Pix Principal. Outras carteiras e meios de pagamento podem ter condições diferentes."}
          </p>
        </form>
      </div>
    </section>
  );
}

const faqs = [
  {
    question: "O que eu preciso para começar?",
    answer:
      "Crie sua conta, preencha os dados solicitados e conclua a verificação. Depois da aprovação, você pode usar as formas de recebimento disponíveis para sua operação.",
  },
  {
    question: "Preciso saber programar para usar?",
    answer:
      "Não. Você pode criar cobranças e links de pagamento pelo painel. Se quiser integrar seu próprio sistema, a API e a documentação estão disponíveis para sua equipe.",
  },
  {
    question: "Quais formas de pagamento estão disponíveis?",
    answer:
      "A plataforma oferece Pix, cartão e boleto, além de links de pagamento. A disponibilidade e as condições de cada modalidade podem variar conforme a configuração da sua conta.",
  },
  {
    question: "Como funcionam as taxas e os saques?",
    answer:
      "As taxas dependem do meio de pagamento e da carteira utilizada. A simulação acima consulta a taxa vigente do Pix Principal. Consulte no painel as condições, o saldo disponível e as informações da operação antes de solicitar um saque.",
  },
  {
    question: "Posso conectar bots e agentes de IA?",
    answer:
      "Sim. Você pode conectar fluxos via API e webhooks, usar as integrações com bots e configurar o servidor MCP da LaranjaPay. A documentação mostra os recursos disponíveis e os requisitos de autenticação.",
  },
];

function FAQ() {
  return (
    <section className="next-faq next-container" aria-labelledby="faq-title">
      <div>
        <Eyebrow light>VAMOS SIMPLIFICAR</Eyebrow>
        <h2 id="faq-title">
          Boas perguntas.
          <br />
          <span>Respostas diretas.</span>
        </h2>
        <Link className="next-text-link" to="/docs">
          Mais detalhes na documentação <ArrowUpRight size={16} />
        </Link>
      </div>
      <div className="next-faq-list">
        {faqs.map((faq, index) => (
          <details key={faq.question} name="landing-faq">
            <summary>
              <span className="faq-number">0{index + 1}</span>
              <span>{faq.question}</span>
              <Plus size={18} />
            </summary>
            <p>{faq.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function Footer() {
  return (
    <>
      <section className="next-final" id="comece">
        <div className="next-container">
          <div className="final-overline">
            <span>O FUTURO DO SEU NEGÓCIO</span>
            <span>
              COMEÇA COM UM MOVIMENTO <ArrowUpRight size={14} />
            </span>
          </div>
          <h2>
            Pronto para o<br />
            <span>próximo nível?</span>
          </h2>
          <div className="final-bottom">
            <p>
              Sua próxima grande ideia merece
              <br />
              uma nova forma de receber.
            </p>
            <Signup section="final_cta" className="next-button-dark">
              Criar minha conta
            </Signup>
          </div>
          <div className="final-symbol" aria-hidden="true">
            <ArrowUpRight />
          </div>
        </div>
      </section>
      <footer className="next-footer next-container">
        <div className="footer-main">
          <div>
            <a href="#inicio" aria-label="LaranjaPay — voltar ao início">
              <Brand />
            </a>
            <p>
              Pagamentos para quem
              <br />
              está sempre em movimento.
            </p>
          </div>
          <div className="footer-links">
            <div>
              <span>PLATAFORMA</span>
              <a href="#recursos">Recursos</a>
              <a href="#integracoes">Integrações</a>
              <a href="#taxas">Taxas</a>
            </div>
            <div>
              <span>DESENVOLVEDORES</span>
              <Link to="/docs">
                Documentação <ArrowUpRight size={12} />
              </Link>
              <Link to="/scripts">
                Scripts <ArrowUpRight size={12} />
              </Link>
            </div>
            <div>
              <span>LEGAL</span>
              <Link to="/termos">Termos de uso</Link>
              <Link to="/privacidade">Privacidade</Link>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} LaranjaPay. Todos os direitos reservados.</span>
          <span>
            Feito no Brasil. Para ir além. <span className="footer-brazil">BR ↗</span>
          </span>
        </div>
      </footer>
    </>
  );
}

export default function LandingPage() {
  return (
    <div className="lp-next">
      <a className="next-skip-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <Header />
      <main id="conteudo">
        <Hero />
        <ProductDemo />
        <Integration />
        <GettingStarted />
        <Fees />
        <FAQ />
        <Footer />
      </main>
    </div>
  );
}
