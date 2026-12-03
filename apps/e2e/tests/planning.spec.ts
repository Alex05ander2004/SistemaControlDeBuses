import { expect, test } from '@playwright/test';
import { ADMIN, SAMPLE_PASSWORD, TIME_ZONE } from '../env';
import { chooseOption, dayFromToday, signIn, signOut } from './support';

test('el administrador planifica un viaje y el colaborador lo ve', async ({ page }) => {
  const worker = { username: 'lquispe', password: SAMPLE_PASSWORD };
  const date = dayFromToday(7, TIME_ZONE);
  await signIn(page, ADMIN);

  await test.step('crea el colaborador', async () => {
    await page.goto('/usuarios/nuevo');
    await page.getByLabel('Nombre completo').fill('Lucía Quispe');
    await page.getByLabel('DNI').fill('45671234');
    await page.getByLabel('Fecha de nacimiento').fill('1994-03-15');
    await page.getByLabel('Sexo').selectOption('FEMALE');
    await page.getByLabel('Usuario', { exact: true }).fill(worker.username);
    await page.getByLabel('Correo').fill('lucia@airova.test');
    await page.getByLabel('Contraseña', { exact: true }).fill(worker.password);
    await page.getByLabel('Rol').selectOption('WORKER');
    await page.getByRole('button', { name: 'Crear usuario' }).click();
    await expect(page.getByRole('status')).toContainText('Lucía Quispe fue creado');
  });

  await test.step('crea bus, ruta y horario', async () => {
    await page.goto('/buses/nuevo');
    await page.getByLabel('Placa').fill('e2e-100');
    await page.getByLabel('Asientos').fill('30');
    await page.getByLabel('Marca').fill('Volvo');
    await page.getByLabel('Modelo').fill('B270F');
    await page.getByRole('button', { name: 'Crear bus' }).click();
    await expect(page.getByRole('status')).toContainText('E2E-100');

    await page.goto('/rutas/nuevo');
    await page.getByLabel('Origen').fill('Terminal Norte');
    await page.getByLabel('Destino').fill('Almacén Sur');
    await page.getByRole('button', { name: 'Crear ruta' }).click();
    await expect(page.getByRole('status')).toContainText('fue creada');

    await page.goto('/horarios/nuevo');
    await page.getByLabel('Fecha').fill(date);
    await page.getByLabel('Hora de salida').fill('09:00');
    await page.getByLabel('Hora de llegada').fill('10:00');
    await page.getByRole('button', { name: 'Crear horario' }).click();
    await expect(page).toHaveURL(/\/horarios$/);
  });

  await test.step('crea el turno y asigna al colaborador', async () => {
    await page.goto('/turnos/nuevo');
    await chooseOption(page, 'Ruta', 'Terminal Norte');
    await chooseOption(page, 'Horario', '09:00–10:00');
    await chooseOption(page, 'Bus', 'E2E-100');
    await chooseOption(page, 'Conductor', 'Mario Silva');
    await page.getByRole('button', { name: 'Crear turno' }).click();
    await expect(page.getByRole('status')).toContainText('Turno creado');

    await page.getByRole('button', { name: 'Asignar pasajeros' }).click();
    await page.getByRole('checkbox', { name: /Lucía Quispe/ }).check();
    await page.getByRole('button', { name: 'Asignar (1)' }).click();
    await expect(page.getByRole('status')).toContainText('Se asignó 1 pasajero');
  });

  await test.step('no deja dar de baja un bus con ese turno pendiente', async () => {
    await page.goto('/buses');
    await page.getByRole('button', { name: 'Dar de baja bus E2E-100' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Dar de baja' }).click();
    await expect(page.getByRole('alert')).toContainText('turno');
    await expect(page.getByRole('row', { name: /E2E-100/ })).toContainText('Activo');
  });

  await test.step('el colaborador ve su viaje', async () => {
    await signOut(page);
    await signIn(page, worker);
    await expect(page.getByText('Terminal Norte')).toBeVisible();
    await expect(page.getByText('09:00 – 10:00')).toBeVisible();
  });
});
