// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { RouterProvider, createRouter, createRootRoute, createRoute, createMemoryHistory } from '@tanstack/react-router';
import { AdminShell } from './AdminShell';

vi.mock('@/lib/api/auth.functions', () => ({
  logoutFn: vi.fn(),
}));

function renderShell() {
  const rootRoute = createRootRoute({
    component: () => <AdminShell><p>conteúdo da página</p></AdminShell>,
  });
  const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: () => null });
  const history = createMemoryHistory({ initialEntries: ['/'] });
  const router = createRouter({ routeTree: rootRoute.addChildren([indexRoute]), history });
  return render(<RouterProvider router={router} />);
}

describe('AdminShell', () => {
  afterEach(() => {
    cleanup();
    document.documentElement.classList.remove('dark');
  });

  it('força o tema dark ao montar', async () => {
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    renderShell();
    await screen.findByText('conteúdo da página');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('renderiza a navegação mobile (bottom nav) mesmo em viewport estreito', async () => {
    renderShell();
    await screen.findByText('conteúdo da página');
    expect(screen.getAllByText('Visão geral').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Usuários').length).toBeGreaterThan(0);
  });

  it('renderiza o conteúdo passado como children', async () => {
    renderShell();
    expect(await screen.findByText('conteúdo da página')).toBeTruthy();
  });
});
