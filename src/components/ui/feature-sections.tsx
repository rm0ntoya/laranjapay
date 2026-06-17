import { cn } from "@/lib/utils";
import { BarChart3, ShieldCheck, FileSpreadsheet, type LucideIcon } from "lucide-react";

type Feature = {
  icon: LucideIcon;
  title: string;
  desc: string;
};

const FEATURES: Feature[] = [
  {
    icon: BarChart3,
    title: "Análise em tempo real",
    desc: "Insights instantâneos das suas finanças com dashboards ao vivo e dados sempre atualizados.",
  },
  {
    icon: ShieldCheck,
    title: "Segurança de nível bancário",
    desc: "Criptografia ponta a ponta, autenticação em dois fatores e conformidade com a LGPD.",
  },
  {
    icon: FileSpreadsheet,
    title: "Relatórios personalizáveis",
    desc: "Exporte relatórios financeiros profissionais e prontos para auditoria em poucos cliques.",
  },
];

export default function FeatureSections({ className }: { className?: string }) {
  return (
    <section className={cn("mx-auto max-w-6xl px-5 py-20", className)}>
      <div className="mx-auto max-w-2xl text-center">
        <span className="text-sm font-semibold uppercase tracking-wider text-lp-orange">
          Recursos poderosos
        </span>
        <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground md:text-4xl">
          Tudo que você precisa em um só lugar
        </h2>
        <p className="mt-4 text-muted-foreground">
          Gerencie, acompanhe e expanda suas finanças com segurança e eficiência.
        </p>
      </div>

      <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f) => (
          <article
            key={f.title}
            className="group h-full rounded-3xl border border-border bg-card p-7 shadow-soft transition-all duration-300 hover:-translate-y-1.5 hover:border-lp-orange-light/40 hover:shadow-elevated"
          >
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-brand text-primary-foreground shadow-soft transition-transform group-hover:scale-110">
              <f.icon className="h-6 w-6" />
            </span>
            <h3 className="mt-5 text-lg font-semibold text-foreground">{f.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
