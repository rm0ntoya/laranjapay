import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { db } from '@/src/db/client';
import { users } from '@/src/db/schema';
import { getSession } from '@/src/lib/session';
import Sidebar from '@/components/app-shell/sidebar';
import BottomNav from '@/components/app-shell/bottom-nav';
import TopBar from '@/components/app-shell/top-bar';

export default async function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await getSession();
  if (!session.userId) redirect('/entrar');

  const [u] = await db
    .select({ k: users.kycStatus, email: users.email, nome: users.fullName })
    .from(users)
    .where(eq(users.id, session.userId));

  if (!u) redirect('/entrar');
  if (u.k !== 'approved') redirect('/onboarding');

  return (
    <div className="min-h-dvh">
      <div aria-hidden className="app-aurora pointer-events-none fixed inset-0 -z-10" />
      <Sidebar nome={u.nome} email={u.email} />
      <div className="flex min-h-dvh flex-col lg:pl-[var(--sidebar-w)]">
        <TopBar nome={u.nome} />
        <main className="flex-1 pb-[calc(var(--bottomnav-h)+1rem)] lg:pb-6">{children}</main>
      </div>
      <BottomNav />
    </div>
  );
}
