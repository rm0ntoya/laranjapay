import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/app/conquistas')({
  head: () => ({ meta: [{ title: 'Conquistas — LaranjaPay' }] }),
  component: Conquistas,
});

function Conquistas() {
  return (
    <div className="flex items-center justify-center min-h-screen">
      <p className="text-muted-foreground">Conquistas em construção...</p>
    </div>
  );
}
