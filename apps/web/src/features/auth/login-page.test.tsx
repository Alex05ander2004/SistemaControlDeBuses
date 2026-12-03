import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '@/router';
import { AuthProvider } from './auth-provider';

function renderApp(initialPath: string) {
  const router = createMemoryRouter(routes, { initialEntries: [initialPath] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
  return router;
}

describe('login', () => {
  // La sesión es simulada, pero el dashboard pide datos: se responden aquí, sin red.
  beforeEach(() => vi.stubGlobal('fetch', () => new Promise<Response>(() => {})));
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('redirige a /login cuando no hay sesión', async () => {
    const router = renderApp('/usuarios');
    expect(await screen.findByRole('heading', { name: 'Bienvenido de nuevo' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('muestra errores de validación con campos vacíos', async () => {
    renderApp('/login');
    await userEvent.click(await screen.findByRole('button', { name: /ingresar al sistema/i }));
    expect(await screen.findByText('Ingresa tu usuario o correo')).toBeInTheDocument();
    expect(screen.getByText('Ingresa tu contraseña')).toBeInTheDocument();
  });

  it('con credenciales de un administrador entra al dashboard', async () => {
    const router = renderApp('/login');
    await userEvent.type(await screen.findByLabelText('Usuario o correo'), 'admin');
    await userEvent.type(screen.getByLabelText('Contraseña'), 'cualquiera');
    await userEvent.click(screen.getByRole('button', { name: /ingresar al sistema/i }));
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });
});
