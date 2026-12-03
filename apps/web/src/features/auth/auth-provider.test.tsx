import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch, AUTH_EXPIRED_EVENT } from '@/lib/api';
import { useAuth } from './auth-context';
import { AuthProvider } from './auth-provider';
import * as authService from './auth-service';
import type { AuthUser } from './types';

vi.mock('./auth-service', () => ({
  login: vi.fn(),
  logout: vi.fn(),
  restoreSession: vi.fn(),
}));

const ana: AuthUser = { id: 'a', fullName: 'Ana', username: 'ana', role: 'DRIVER' };
const beto: AuthUser = { id: 'b', fullName: 'Beto', username: 'beto', role: 'DRIVER' };
const KEY = ['attendance', 'my-shifts'];

function Probe() {
  const { user, login, logout } = useAuth();
  return (
    <>
      <p>{user ? user.fullName : 'sin sesión'}</p>
      <button onClick={() => void logout()}>salir</button>
      <button onClick={() => void login({ username: 'beto', password: 'x' })}>entrar</button>
    </>
  );
}

async function renderAs(user: AuthUser) {
  vi.mocked(authService.restoreSession).mockResolvedValueOnce(user);
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </QueryClientProvider>,
  );
  await screen.findByText(user.fullName);
  client.setQueryData(KEY, ['datos privados de Ana']);
  return client;
}

const unauthorized = () => new Response(JSON.stringify({ message: 'expirada' }), { status: 401 });

describe('aislamiento de datos entre cuentas', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => vi.stubGlobal('fetch', fetchMock));
  afterEach(() => {
    // Se desmonta antes de quitar el mock: una recarga tardía iría a la red de verdad.
    cleanup();
    vi.resetAllMocks();
    vi.unstubAllGlobals();
  });

  it('al cerrar sesión se vacía la caché', async () => {
    const client = await renderAs(ana);
    await userEvent.click(screen.getByText('salir'));
    await screen.findByText('sin sesión');
    expect(client.getQueryData(KEY)).toBeUndefined();
  });

  it('al iniciar sesión se descarta lo que hubiera de la cuenta anterior', async () => {
    const client = await renderAs(ana);
    vi.mocked(authService.login).mockResolvedValueOnce(beto);
    await userEvent.click(screen.getByText('entrar'));
    await screen.findByText('Beto');
    expect(client.getQueryData(KEY)).toBeUndefined();
  });

  it('si la sesión expira se vacía la caché', async () => {
    const client = await renderAs(ana);
    window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    await screen.findByText('sin sesión');
    expect(client.getQueryData(KEY)).toBeUndefined();
  });

  it('si la renovación devuelve la misma cuenta, reintenta y conserva los datos', async () => {
    const client = await renderAs(ana);
    vi.mocked(authService.restoreSession).mockResolvedValueOnce(ana);
    fetchMock.mockResolvedValueOnce(unauthorized());
    fetchMock.mockResolvedValueOnce(new Response('{"ok":true}', { status: 200 }));

    await expect(apiFetch('/my/shifts')).resolves.toEqual({ ok: true });
    expect(client.getQueryData(KEY)).toEqual(['datos privados de Ana']);
  });

  it('si otra pestaña cambió de cuenta, no repite la petición en su nombre y limpia los datos', async () => {
    const client = await renderAs(ana);
    vi.mocked(authService.restoreSession).mockResolvedValueOnce(beto);
    fetchMock.mockResolvedValueOnce(unauthorized());

    await expect(
      apiFetch('/shifts/s/passengers/w/attendance', { method: 'PATCH', body: '{}' }),
    ).rejects.toMatchObject({ status: 401 });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByText('Beto')).toBeInTheDocument());
    expect(client.getQueryData(KEY)).toBeUndefined();
  });
});
