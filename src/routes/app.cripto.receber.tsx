import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/app/cripto/receber')({
  beforeLoad: () => { throw redirect({ to: '/app/cripto' }); },
  component: () => null,
});
