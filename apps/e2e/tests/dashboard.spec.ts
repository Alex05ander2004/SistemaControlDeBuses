import { expect, test } from '@playwright/test';
import { ADMIN, DRIVER } from '../env';
import { signIn } from './support';

test('el dashboard del administrador muestra datos del servidor', async ({ page }) => {
  await signIn(page, ADMIN);

  // El seed deja al menos un turno para hoy.
  await expect(page.getByRole('group', { name: 'Turnos de hoy' })).toContainText(/[1-9]/);
  await page.getByText('Ver como tabla').click();
  await expect(page.getByRole('table', { name: /últimos 7 días/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Los Olivos/ })).toBeVisible();
});

test('en móvil el conductor navega con la barra inferior', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await signIn(page, DRIVER);

  const bar = page.getByRole('navigation', { name: 'Navegación inferior' });
  await bar.getByRole('link', { name: 'Perfil' }).click();
  await expect(page).toHaveURL(/\/perfil$/);
  await bar.getByRole('link', { name: 'Mis turnos' }).click();
  await expect(page).toHaveURL(/\/conductor$/);
});
