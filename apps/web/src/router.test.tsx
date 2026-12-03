import { isValidElement } from 'react';
import type { RouteObject } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { routes } from './router';

function flatten(list: RouteObject[]): RouteObject[] {
  return list.flatMap((route) => [route, ...flatten(route.children ?? [])]);
}

describe('rutas de formularios', () => {
  it('cada alta y edición tiene su propia key para no heredar datos', () => {
    const forms = flatten(routes).filter((route) => /(nuevo|editar)$/.test(route.path ?? ''));
    expect(forms).toHaveLength(12);
    for (const route of forms) {
      const key = isValidElement(route.element) ? route.element.key : null;
      expect(key).toBe(route.path!.endsWith('nuevo') ? 'new' : 'edit');
    }
  });
});
