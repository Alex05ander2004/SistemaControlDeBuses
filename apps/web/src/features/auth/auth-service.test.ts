import { afterEach, describe, expect, it, vi } from 'vitest';

// La configuración de tests activa el login simulado; aquí se prueba el real.
vi.stubEnv('VITE_MOCK_AUTH', 'false');
const { logout, restoreSession } = await import('./auth-service');

describe('cerrar sesión con una renovación en curso', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('espera a la renovación, cierra después y no permite otra mientras tanto', async () => {
    const calls: string[] = [];
    let finishRefresh!: () => void;
    vi.stubGlobal('fetch', (input: string) => {
      const path = new URL(input).pathname;
      calls.push(path);
      if (path === '/auth/logout') return Promise.resolve(new Response(null, { status: 204 }));
      return new Promise<Response>((resolve) => {
        finishRefresh = () =>
          resolve(new Response(JSON.stringify({ accessToken: 't', user: {} }), { status: 200 }));
      });
    });

    const restoring = restoreSession();
    const closing = logout();
    await expect(restoreSession()).resolves.toBeNull();
    expect(calls).toEqual(['/auth/refresh']);

    finishRefresh();
    await Promise.all([restoring, closing]);
    expect(calls).toEqual(['/auth/refresh', '/auth/logout']);
  });
});
