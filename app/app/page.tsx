import Link from 'next/link';
import { ArrowDownLeft, ArrowUpRight, Receipt, BarChart3, Shield, Users, HelpCircle } from 'lucide-react';

export default function AppHome() {
  return (
    <main className="p-6">
      <h1 className="text-2xl font-bold">Início</h1>
      <p className="text-muted-foreground">Dashboard (Plano 3+).</p>

      <Link
        href="/app/receber"
        className="mt-6 flex items-center gap-3 rounded-lg border bg-card p-4 transition-colors hover:bg-accent"
      >
        <ArrowDownLeft className="size-6 text-success" />
        <div>
          <p className="font-medium">Receber via PIX</p>
          <p className="text-sm text-muted-foreground">Gere uma cobrança com QR code</p>
        </div>
      </Link>

      <Link
        href="/app/enviar"
        className="mt-3 flex items-center gap-3 rounded-lg border bg-card p-4 transition-colors hover:bg-accent"
      >
        <ArrowUpRight className="size-6 text-destructive" />
        <div>
          <p className="font-medium">Enviar via PIX</p>
          <p className="text-sm text-muted-foreground">Transferência com chave de segurança</p>
        </div>
      </Link>

      <Link
        href="/app/extrato"
        className="mt-3 flex items-center gap-3 rounded-lg border bg-card p-4 transition-colors hover:bg-accent"
      >
        <Receipt className="size-6 text-muted-foreground" />
        <div>
          <p className="font-medium">Extrato</p>
          <p className="text-sm text-muted-foreground">Histórico de transações</p>
        </div>
      </Link>

      <Link
        href="/app/relatorios"
        className="mt-3 flex items-center gap-3 rounded-lg border bg-card p-4 transition-colors hover:bg-accent"
      >
        <BarChart3 className="size-6 text-muted-foreground" />
        <div>
          <p className="font-medium">Relatórios</p>
          <p className="text-sm text-muted-foreground">Entradas, saídas e saldo no tempo</p>
        </div>
      </Link>
      <Link
        href="/app/config/seguranca"
        className="mt-3 flex items-center gap-3 rounded-lg border bg-card p-4 transition-colors hover:bg-accent"
      >
        <Shield className="size-6 text-muted-foreground" />
        <div>
          <p className="font-medium">Segurança</p>
          <p className="text-sm text-muted-foreground">Trocar senha e chave de segurança</p>
        </div>
      </Link>
      <Link
        href="/app/contatos"
        className="mt-3 flex items-center gap-3 rounded-lg border bg-card p-4 transition-colors hover:bg-accent"
      >
        <Users className="size-6 text-muted-foreground" />
        <div>
          <p className="font-medium">Contatos</p>
          <p className="text-sm text-muted-foreground">Favoritos para enviar PIX mais rápido</p>
        </div>
      </Link>

      <Link
        href="/app/ajuda"
        className="mt-3 flex items-center gap-3 rounded-lg border bg-card p-4 transition-colors hover:bg-accent"
      >
        <HelpCircle className="size-6 text-muted-foreground" />
        <div>
          <p className="font-medium">Ajuda</p>
          <p className="text-sm text-muted-foreground">Perguntas frequentes e abertura de chamados</p>
        </div>
      </Link>
    </main>
  );
}
