import { useState } from 'react';
import { Copy, Check, AlertTriangle } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface Props {
  open: boolean;
  clientId: string;
  clientSecret: string;
  signingKey: string;
  onClose: () => void;
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-foreground/60">{label}</p>
      <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/50 px-3 py-2">
        <code className="flex-1 overflow-hidden text-ellipsis text-xs font-mono text-foreground">{value}</code>
        <button onClick={copy} className="shrink-0 text-foreground/40 hover:text-foreground transition-colors">
          {copied ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

export function CredentialsRevealDialog({ open, clientId, clientSecret, signingKey, onClose }: Props) {
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Credenciais do aplicativo</DialogTitle>
        </DialogHeader>
        <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-3 flex gap-2">
          <AlertTriangle className="h-4 w-4 text-yellow-500 shrink-0 mt-0.5" />
          <p className="text-xs text-yellow-700 dark:text-yellow-300">
            Guarde o <strong>Client Secret</strong> e a <strong>Signing Key</strong> agora.
            Eles não serão exibidos novamente.
          </p>
        </div>
        <div className="space-y-3">
          <CopyField label="App ID (Client ID)" value={clientId} />
          <CopyField label="Client Secret" value={clientSecret} />
          <CopyField label="Signing Key (para cashout)" value={signingKey} />
        </div>
        <Button onClick={onClose} className="w-full mt-2">Entendi, já salvei</Button>
      </DialogContent>
    </Dialog>
  );
}
