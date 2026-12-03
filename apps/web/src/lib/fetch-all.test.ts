import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchAllPages } from './fetch-all';

describe('fetchAllPages', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('recorre todas las páginas y conserva los filtros', async () => {
    const urls: URL[] = [];
    vi.stubGlobal('fetch', async (input: string) => {
      const url = new URL(input);
      urls.push(url);
      const start = (Number(url.searchParams.get('page')) - 1) * 100;
      const items = Array.from({ length: Math.min(100, 230 - start) }, (_, i) => start + i);
      return new Response(JSON.stringify({ items, total: 230 }), { status: 200 });
    });

    const result = await fetchAllPages<number>('/users?role=WORKER');

    expect(result.items).toHaveLength(230);
    expect(result.items.at(-1)).toBe(229);
    expect(urls.map((url) => url.searchParams.get('page'))).toEqual(['1', '2', '3']);
    expect(urls.every((url) => url.searchParams.get('role') === 'WORKER')).toBe(true);
  });
});
