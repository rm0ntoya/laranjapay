import { createFileRoute, notFound } from '@tanstack/react-router';
import { listAppsFn } from '@/lib/api/apps.functions';
import { AppDetailPage } from '@/components/api-apps/AppDetailPage';
import type { ApiApp } from '@/db/schema';

export const Route = createFileRoute('/app/api/$appId')({
  loader: async ({ params }) => {
    const apps = await listAppsFn() as ApiApp[];
    const app = apps.find(a => a.id === params.appId);
    if (!app) throw notFound();
    return app;
  },
  component: () => {
    const app = Route.useLoaderData() as ApiApp;
    return <AppDetailPage app={app} />;
  },
});
