import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { db } from '@/src/db/client';
import { users } from '@/src/db/schema';
import { getSession } from '@/src/lib/session';
import NotificacoesBell from '@/components/notificacoes-bell';

export default async function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await getSession();
  if (!session.userId) redirect('/entrar');

  const [u] = await db
    .select({ k: users.kycStatus })
    .from(users)
    .where(eq(users.id, session.userId));

  if (!u) redirect('/entrar');
  if (u.k !== 'approved') redirect('/onboarding');

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-end border-b bg-background p-2">
        <NotificacoesBell />
      </header>
      {children}
    </>
  );
}
