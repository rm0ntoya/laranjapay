import { createFileRoute, Outlet, useLocation } from '@tanstack/react-router';
import { useState } from 'react';
import { Plus, KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { listAppsFn } from '@/lib/api/apps.functions';
import { AppCard } from '@/components/api-apps/AppCard';
import { CreateAppDialog } from '@/components/api-apps/CreateAppDialog';
import { CredentialsRevealDialog } from '@/components/api-apps/CredentialsRevealDialog';
import type { ApiApp } from '@/db/schema';

export const Route = createFileRoute('/app/api')({
  loader: () => listAppsFn(),
  component: ApiAppsPage,
});

function ApiAppsPage() {
  const { pathname } = useLocation();
  if (pathname !== '/app/api') return <Outlet />;

  const initialApps = Route.useLoaderData() as ApiApp[];
  const [apps, setApps] = useState(initialApps);
  const [createOpen, setCreateOpen] = useState(false);
  const [credentials, setCredentials] = useState<{ app: ApiApp; clientSecret: string; signingKey: string } | null>(null);

  const handleCreated = (result: { app: unknown; clientSecret: string; signingKey: string }) => {
    const app = result.app as ApiApp;
    setApps(prev => [...prev, app]);
    setCredentials({ app, clientSecret: result.clientSecret, signingKey: result.signingKey });
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">API</h1>
          <p className="text-sm text-foreground/60 mt-0.5">Gerencie aplicativos que acessam sua conta via API</p>
        </div>
        <Button onClick={() => setCreateOpen(true)} className="gap-2">
          <Plus className="h-4 w-4" /> Novo aplicativo
        </Button>
      </div>

      {apps.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-12 text-center">
          <KeyRound className="mx-auto h-10 w-10 text-foreground/20 mb-3" />
          <p className="text-sm text-foreground/60">Nenhum aplicativo ainda. Crie um para começar.</p>
        </div>
      ) : (
        <div className="grid gap-3">
          {apps.map(app => <AppCard key={app.id} app={app} />)}
        </div>
      )}

      <CreateAppDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={handleCreated}
      />

      {credentials && (
        <CredentialsRevealDialog
          open
          clientId={credentials.app.clientId}
          clientSecret={credentials.clientSecret}
          signingKey={credentials.signingKey}
          onClose={() => setCredentials(null)}
        />
      )}
    </div>
  );
}
