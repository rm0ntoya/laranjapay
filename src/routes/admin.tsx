import { createFileRoute, Outlet, redirect, notFound } from '@tanstack/react-router';
import { AdminShell } from '@/components/admin/AdminShell';
import { getAdminFn } from '@/lib/api/admin.functions';

export const Route = createFileRoute('/admin')({
  beforeLoad: async () => {
    const { userId, role } = await getAdminFn();
    if (!userId) throw redirect({ to: '/auth' });
    if (role !== 'admin') throw notFound();
  },
  component: () => (
    <AdminShell>
      <Outlet />
    </AdminShell>
  ),
});
