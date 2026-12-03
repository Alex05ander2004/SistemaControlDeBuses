import { apiFetch } from './api';

const PAGE_SIZE = 100;
/** Tope de seguridad: 5000 elementos. Si se alcanza, `items.length < total`. */
const MAX_PAGES = 50;

export interface AllPages<T> {
  items: T[];
  total: number;
}

/** Recorre todas las páginas de una lista de la API (para selectores, que no pueden recortarse). */
export async function fetchAllPages<T>(path: string): Promise<AllPages<T>> {
  const separator = path.includes('?') ? '&' : '?';
  const items: T[] = [];
  let total = 0;
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const data = await apiFetch<{ items: T[]; total: number }>(
      `${path}${separator}page=${page}&pageSize=${PAGE_SIZE}`,
    );
    items.push(...data.items);
    total = data.total;
    if (data.items.length < PAGE_SIZE || items.length >= total) break;
  }
  return { items, total };
}
