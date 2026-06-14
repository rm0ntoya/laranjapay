'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowDownLeft, ArrowUpRight, ChevronRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { formatBRL, tempoRelativo } from '@/components/format';

interface Tx {
  id: string;
  direcao: 'cash_in' | 'cash_out';
  estado: string;
  valorBaseCents: number;
  contraparte: string | null;
  createdAt: string;
}

export default function UltimasTransacoes() {
  const [items, setItems] = useState<Tx[] | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    let vivo = true;
    fetch('/api/transacoes?limit=6')
      .then((res) => { if (!res.ok) throw new Error(); return res.json(); })
      .then((j) => { if (vivo) setItems(j.items ?? []); })
      .catch(() => { if (vivo) setErro(true); });
    return () => { vivo = false; };
  }, []);

  return (
    <Card className="shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base font-semibold">Últimas transações</CardTitle>
        <Link href="/app/extrato" className="flex items-center gap-0.5 text-xs font-medium text-primary hover:text-primary-hover">
          Ver extrato <ChevronRight className="size-3.5" />
        </Link>
      </CardHeader>
      <CardContent>
        {erro && <p className="py-8 text-center text-sm text-fg-muted">Não foi possível carregar.</p>}
        {!erro && !items && (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-10 animate-pulse rounded bg-surface-2" />)}
          </div>
        )}
        {!erro && items && items.length === 0 && (
          <div className="py-10 text-center">
            <p className="text-sm text-fg-muted">Nenhuma transação ainda.</p>
            <Link href="/app/receber" className="mt-2 inline-block text-sm font-medium text-primary hover:underline">Receber via PIX</Link>
          </div>
        )}
        {!erro && items && items.length > 0 && (
          <Table>
            <TableBody>
              {items.map((t) => {
                const entrada = t.direcao === 'cash_in';
                const Icon = entrada ? ArrowDownLeft : ArrowUpRight;
                return (
                  <TableRow key={t.id} className="border-border">
                    <TableCell className="w-9 py-2.5">
                      <span className={`flex size-8 items-center justify-center rounded-full ${entrada ? 'bg-success-50 text-success' : 'bg-destructive-50 text-destructive'}`}>
                        <Icon className="size-4" />
                      </span>
                    </TableCell>
                    <TableCell className="py-2.5">
                      <div className="font-medium text-foreground">{t.contraparte ?? (entrada ? 'Recebimento' : 'Envio')}</div>
                      <div className="text-xs text-fg-muted">{tempoRelativo(t.createdAt)}</div>
                    </TableCell>
                    <TableCell className="py-2.5">
                      <Badge variant="secondary" className={entrada ? 'text-success' : 'text-destructive'}>
                        {entrada ? 'Recebido' : 'Enviado'}
                      </Badge>
                    </TableCell>
                    <TableCell className={`tnum py-2.5 text-right font-semibold ${entrada ? 'text-success' : 'text-destructive'}`}>
                      {entrada ? '+' : '−'} {formatBRL(t.valorBaseCents)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
