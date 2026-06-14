'use client';
import { useEffect, useState } from 'react';
import { Wallet, Eye, EyeOff } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const STORAGE_KEY = 'ultrapay:saldo-hidden';

export default function SaldoCard({ valor }: { valor: string }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => { setHidden(localStorage.getItem(STORAGE_KEY) === '1'); }, []);

  function toggle() {
    setHidden((v) => {
      const next = !v;
      localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      return next;
    });
  }

  return (
    <Card className="border-0 bg-gradient-brand text-white shadow-brand">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-white/85">
          <Wallet className="size-4" /> Saldo disponível
        </CardTitle>
        <button
          type="button"
          onClick={toggle}
          aria-label={hidden ? 'Mostrar saldo' : 'Ocultar saldo'}
          className="flex size-8 items-center justify-center rounded-md text-white/80 transition-colors hover:bg-white/15"
        >
          {hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </CardHeader>
      <CardContent>
        <div className="tnum text-3xl font-extrabold tracking-tight">
          {hidden ? 'R$ ••••••' : valor}
        </div>
      </CardContent>
    </Card>
  );
}
