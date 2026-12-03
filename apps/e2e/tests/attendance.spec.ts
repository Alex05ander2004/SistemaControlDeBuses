import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { ADMIN, DRIVER, WORKER } from '../env';
import { signIn, signOut } from './support';

// El seed deja un turno para hoy: conductor Mario Silva y pasajera Elena Paredes.
test('la asistencia que marca el conductor llega al colaborador y a los reportes', async ({
  page,
}) => {
  await test.step('el conductor marca, viendo solo parte del DNI', async () => {
    await signIn(page, DRIVER);
    await page.getByRole('link', { name: /Los Olivos/ }).click();
    await expect(page.getByText('DNI •••••002')).toBeVisible();

    const present = page.getByRole('button', { name: 'Asistió: Elena Paredes' });
    await present.click();
    await expect(present).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText(/Marcado a las/)).toBeVisible();
    // Sigue marcado tras recargar: se guardó en el servidor.
    await page.reload();
    await expect(present).toHaveAttribute('aria-pressed', 'true');
    await signOut(page);
  });

  await test.step('el colaborador ve su asistencia', async () => {
    await signIn(page, WORKER);
    const trip = page.getByRole('listitem').filter({ hasText: 'Los Olivos' });
    await expect(trip.getByText('Asistió')).toBeVisible();
    await signOut(page);
  });

  await test.step('el administrador la exporta en CSV', async () => {
    await signIn(page, ADMIN);
    await page.goto('/reportes');
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar CSV' }).click();
    const download = await downloading;

    expect(download.suggestedFilename()).toMatch(/^asistencia_.*\.csv$/);
    const content = await readFile(await download.path(), 'utf8');
    expect(content).toMatch(/Elena Paredes,10000002,Asistió/);
  });
});
