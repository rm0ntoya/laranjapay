export default function EliteBanner() {
  return (
    <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08]">
      <img
        src="/images/painel-elite.png"
        alt="Retratos de figuras icônicas do cinema, em referência aos negócios de peso que já operam com a LaranjaPay"
        className="h-[220px] w-full object-cover sm:h-[260px]"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050505] via-[#050505]/60 to-transparent" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050505]/70 via-transparent to-transparent" />

      <div className="absolute inset-0 flex flex-col justify-center gap-2 px-6 sm:px-9 sm:max-w-md">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Alto padrão</p>
        <h3 className="text-2xl font-medium tracking-tight text-white sm:text-3xl">
          Quem manda em volume,<br />já roda na LaranjaPay
        </h3>
        <p className="max-w-sm text-[14px] leading-relaxed text-white/60">
          Do primeiro PIX aos milhões — a mesma infraestrutura que segura os grandes nomes.
        </p>
      </div>
    </div>
  )
}
