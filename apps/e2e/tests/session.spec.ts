import { expect, test } from '@playwright/test';
import { ADMIN, DRIVER, WORKER } from '../env';
import { signIn, signOut } from './support';

test('rechaza credenciales incorrectas', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Usuario o correo').fill(ADMIN.username);
  await page.getByLabel('Contraseña', { exact: true }).fill('no-es-la-clave');
  await page.getByRole('button', { name: 'Ingresar al sistema' }).click();

  await expect(page.getByRole('alert')).toContainText('Usuario o contraseña incorrectos');
  await expect(page).toHaveURL(/\/login$/);
});

test('la sesión sobrevive a una recarga y termina al salir', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto('/buses');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Buses' })).toBeVisible();

  await signOut(page);
  await page.goto('/buses');
  await expect(page).toHaveURL(/\/login$/);
});

for (const [name, user, home] of [
  ['el conductor', DRIVER, '/conductor'],
  ['el colaborador', WORKER, '/colaborador'],
] as const) {
  test(`${name} no puede entrar a las pantallas de administración`, async ({ page }) => {
    await signIn(page, user);
    await page.goto('/usuarios');

    await expect(page).toHaveURL(new RegExp(`${home}$`));
    await expect(page.getByRole('link', { name: 'Usuarios' })).toHaveCount(0);
  });
}
