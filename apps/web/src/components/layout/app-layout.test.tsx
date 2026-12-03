import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '@/features/auth/auth-context';
import type { Role } from '@/features/auth/types';
import { AppLayout } from './app-layout';

function renderAs(role: Role) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthContext.Provider
        value={{
          user: { id: 'u', fullName: 'Persona', username: 'p', role },
          status: 'authenticated',
          login: vi.fn(),
          logout: vi.fn(),
        }}
      >
        <MemoryRouter>
          <AppLayout />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

const bottomBar = () => screen.queryByRole('navigation', { name: 'Navegación inferior' });

describe('navegación móvil', () => {
  afterEach(cleanup);

  it('el conductor tiene barra inferior y no menú desplegable', () => {
    renderAs('DRIVER');
    const links = within(bottomBar()!).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/conductor', '/perfil']);
    expect(screen.queryByRole('button', { name: 'Abrir menú' })).not.toBeInTheDocument();
  });

  it.each(['ADMIN', 'WORKER'] as const)('%s conserva el menú desplegable', (role) => {
    renderAs(role);
    expect(bottomBar()).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abrir menú' })).toBeInTheDocument();
  });
});
