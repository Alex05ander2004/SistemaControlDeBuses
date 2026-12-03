import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMarkAttendance } from './attendance-api';

const KEY = ['attendance', 'driver-shift', 's-1'];

describe('useMarkAttendance', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('envía las marcas de una en una y un fallo no revierte las demás', async () => {
    const pending: { path: string; reply: (status: number) => void }[] = [];
    vi.stubGlobal('fetch', (input: string) => {
      return new Promise<Response>((resolve) => {
        pending.push({
          path: new URL(input).pathname,
          reply: (status) => resolve(new Response(JSON.stringify({}), { status })),
        });
      });
    });
    const client = new QueryClient();
    const passenger = (workerId: string) => ({ workerId, attendance: 'PENDING', markedAt: null });
    client.setQueryData(KEY, { passengers: [passenger('a'), passenger('b')] });
    const states = () =>
      client
        .getQueryData<{ passengers: { attendance: string }[] }>(KEY)!
        .passengers.map((p) => p.attendance);

    const { result } = renderHook(() => useMarkAttendance('s-1'), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    act(() => {
      result.current.mutate({ workerId: 'a', attendance: 'PRESENT' });
      result.current.mutate({ workerId: 'b', attendance: 'ABSENT' });
    });

    // Ambas se ven al instante, pero solo una petición está en curso.
    await waitFor(() => expect(states()).toEqual(['PRESENT', 'ABSENT']));
    await waitFor(() => expect(pending).toHaveLength(1));

    act(() => pending[0].reply(409));
    await waitFor(() => expect(pending).toHaveLength(2));
    expect(states()).toEqual(['PENDING', 'ABSENT']);
    expect(pending[1].path).toContain('/passengers/b/');
    act(() => pending[1].reply(200));
  });
});
