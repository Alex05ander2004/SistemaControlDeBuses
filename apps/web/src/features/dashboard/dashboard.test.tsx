import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Dashboard } from './dashboard-api';
import { DashboardPage } from './dashboard-page';

const shift = (id: string, departureTime: string, present: number, pending: number) => ({
  id,
  active: true,
  route: { id: 'r', origin: `Origen ${id}`, destination: 'Planta', active: true },
  schedule: { id: 'h', date: '2026-12-02', departureTime, arrivalTime: '23:00' },
  bus: { id: 'b', plate: 'ABC-123', seats: 40 },
  driver: { id: 'd', fullName: 'Mario Silva' },
  passengerCount: present + pending + 1,
  summary: { present, absent: 1, pending },
});

const DATES = ['11-26', '11-27', '11-28', '11-29', '11-30', '12-01', '12-02'];
const week = (present: number) =>
  DATES.map((day, i) => ({
    date: `2026-${day}`,
    present: i === 0 ? present : 0,
    absent: 0,
    pending: 0,
  }));

const data: Dashboard = {
  date: '2026-12-02',
  buses: { active: 3, maintenance: 1, retired: 2 },
  shifts: [shift('a', '06:30', 2, 0), shift('b', '14:00', 1, 3)],
  week: week(5),
};

function renderPage(response: () => Response) {
  vi.stubGlobal('fetch', async () => response());
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const card = (name: string) => within(screen.getByRole('group', { name }));

describe('dashboard', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('muestra los indicadores del día calculados con datos reales', async () => {
    renderPage(() => new Response(JSON.stringify(data), { status: 200 }));
    await screen.findByRole('group', { name: 'Buses activos' });

    expect(card('Buses activos').getByText('3 / 4')).toBeInTheDocument();
    expect(card('Turnos de hoy').getByText('2')).toBeInTheDocument();
    expect(card('Pasajeros de hoy').getByText('8')).toBeInTheDocument();
    // 3 asistieron de 5 marcas.
    expect(card('Asistencia del día').getByText('60 %')).toBeInTheDocument();
    expect(screen.getByText('Marcado completo')).toBeInTheDocument();
    expect(screen.getByText('3 por marcar')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Origen a/ })).toHaveAttribute('href', '/turnos/a');
    expect(
      within(screen.getByRole('table')).getByRole('row', { name: /26 nov 2026 5 0 0/ }),
    ).toBeInTheDocument();
  });

  it('sin turnos ni marcas no inventa cifras', async () => {
    renderPage(
      () => new Response(JSON.stringify({ ...data, shifts: [], week: week(0) }), { status: 200 }),
    );

    expect(await screen.findByText(/No hay turnos para hoy/)).toBeInTheDocument();
    expect(card('Asistencia del día').getByText('—')).toBeInTheDocument();
  });

  it('permite reintentar si falla', async () => {
    renderPage(() => new Response('{}', { status: 500 }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cargar el resumen');
  });
});
