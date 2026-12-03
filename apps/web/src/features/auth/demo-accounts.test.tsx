import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DemoAccounts } from './demo-accounts';

function renderWith(accounts: unknown[], onSelect = vi.fn()) {
  vi.stubGlobal('fetch', () => Promise.resolve(Response.json({ accounts })));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DemoAccounts disabled={false} onSelect={onSelect} />
    </QueryClientProvider>,
  );
  return onSelect;
}

describe('cuentas de prueba en el login', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('muestra las credenciales y entra con un clic', async () => {
    const onSelect = renderWith([
      { role: 'DRIVER', username: 'demo.conductor', password: 'clave-publica' },
    ]);
    await userEvent.click(await screen.findByRole('button', { name: 'Entrar como Conductor' }));
    expect(screen.getByText('clave-publica')).toBeInTheDocument();
    expect(onSelect).toHaveBeenCalledWith({
      username: 'demo.conductor',
      password: 'clave-publica',
    });
  });

  it('no muestra nada con la demostración apagada', async () => {
    renderWith([]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText('Prueba la aplicación')).not.toBeInTheDocument();
  });
});
