'use client';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Copy, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatBRL } from '@/src/domain/money';

export interface CobrancaInitial {
  id: string;
  status: 'pending' | 'paid' | 'expired';
  valorBaseCents: number;
  liquidoCents: number;
  qrCode: string | null;
  expiresAt: string;
  paidAt: string | null;
}

export function CobrancaStatus({ initial }: { initial: CobrancaInitial }) {
  const [cob, setCob] = useState(initial);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (!cob.qrCode) { setQrDataUrl(null); return; }
    QRCode.toDataURL(cob.qrCode, { width: 240 }).then(setQrDataUrl);
  }, [cob.qrCode]);

  useEffect(() => {
    if (cob.status === 'paid') return;
    const interval = setInterval(async () => {
      const res = await fetch(`/api/cobrancas/${cob.id}`);
      if (!res.ok) return;
      const j = await res.json();
      setCob(j);
    }, 3000);
    return () => clearInterval(interval);
  }, [cob.id, cob.status]);

  async function copy() {
    if (!cob.qrCode) return;
    await navigator.clipboard.writeText(cob.qrCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function retry() {
    setRetrying(true);
    const res = await fetch(`/api/cobrancas/${cob.id}/retry`, { method: 'POST' });
    setRetrying(false);
    if (res.ok) setCob(await res.json());
  }

  if (cob.status === 'paid') {
    return (
      <div className="glass-card anim-up flex w-full flex-col items-center gap-4 rounded-[20px] p-6 text-center">
        <CheckCircle2 className="anim-pop size-12 text-success" />
        <h2 className="text-xl font-bold text-foreground">Pagamento recebido!</h2>
        <p className="text-fg-muted">
          <span className="tnum">{formatBRL(cob.liquidoCents)}</span> creditado na sua conta.
        </p>
      </div>
    );
  }

  const expired = new Date(cob.expiresAt).getTime() < Date.now();

  return (
    <div className="glass-card anim-up flex w-full flex-col items-center gap-4 rounded-[20px] p-6 text-center">
      <p className="tnum text-3xl font-bold text-foreground">{formatBRL(cob.valorBaseCents)}</p>

      {cob.qrCode ? (
        <>
          {qrDataUrl && (
            <div className="glass-inset flex items-center justify-center rounded-2xl p-5">
              <img src={qrDataUrl} alt="QR code PIX" width={240} height={240} />
            </div>
          )}
          <Button onClick={copy} variant="outline" className="gap-2">
            <Copy className="size-4" /> {copied ? 'Copiado!' : 'Copiar código'}
          </Button>
        </>
      ) : (
        <Button onClick={retry} disabled={retrying} className="gap-2">
          <RefreshCw className="size-4" /> {retrying ? 'Gerando…' : 'Tentar novamente'}
        </Button>
      )}

      {expired ? (
        <p className="text-sm text-warning">Cobrança expirada. Pagamentos recebidos ainda serão creditados.</p>
      ) : (
        <p className="text-sm text-fg-muted">Aguardando pagamento…</p>
      )}
    </div>
  );
}
