import Link from 'next/link';
import { ArrowDownLeft, ArrowUpRight, ReceiptText, BarChart3, type LucideIcon } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const ACOES: { href: string; label: string; icon: LucideIcon; cor: string }[] = [
  { href: '/app/receber', label: 'Receber', icon: ArrowDownLeft, cor: 'text-success' },
  { href: '/app/enviar', label: 'Enviar', icon: ArrowUpRight, cor: 'text-destructive' },
  { href: '/app/extrato', label: 'Extrato', icon: ReceiptText, cor: 'text-fg-muted' },
  { href: '/app/relatorios', label: 'Relatórios', icon: BarChart3, cor: 'text-fg-muted' },
];

export default function AcoesRapidas() {
  return (
    <Card className="shadow-sm">
      <CardHeader><CardTitle className="text-base font-semibold">Ações rápidas</CardTitle></CardHeader>
      <CardContent className="grid grid-cols-2 gap-3">
        {ACOES.map(({ href, label, icon: Icon, cor }) => (
          <Link
            key={href}
            href={href}
            className="flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card p-4 text-center transition-all duration-150 hover:-translate-y-0.5 hover:border-border-strong hover:shadow-md"
          >
            <Icon className={`size-6 ${cor}`} />
            <span className="text-sm font-medium text-foreground">{label}</span>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}
