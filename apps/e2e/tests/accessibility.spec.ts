import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { ADMIN, DRIVER, WORKER } from '../env';
import { signIn, signOut } from './support';

// Reglas automáticas de WCAG 2.2 A y AA. Solo lee: no cambia los datos que usan otras pruebas.
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const DESKTOP = { width: 1280, height: 800 };
/** El ancho mínimo que exige el criterio de reflujo (WCAG 1.4.10). */
const NARROW = { width: 320, height: 720 };

async function settle(page: Page) {
  await page.waitForLoadState('networkidle');
  await expect(page.getByText(/^Cargando/)).toHaveCount(0);
}

async function audit(page: Page, screen: string, problems: string[]) {
  await settle(page);
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  for (const violation of violations) {
    const targets = violation.nodes.map((node) => node.target.join(' ')).slice(0, 3);
    problems.push(`${screen}: ${violation.id} ×${violation.nodes.length} → ${targets.join(' | ')}`);
  }

  await page.setViewportSize(NARROW);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  if (overflow > 0) problems.push(`${screen}: desborda ${overflow}px a 320px de ancho`);
  await page.setViewportSize(DESKTOP);
}

async function visit(page: Page, path: string, problems: string[], screen = path) {
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await audit(page, screen, problems);
}

/** Primer enlace de la lista actual cuyo destino cumple el patrón. */
async function firstHref(page: Page, pattern: RegExp): Promise<string> {
  await settle(page);
  const hrefs = await page
    .locator('main a[href]')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
  const found = hrefs.find((href) => pattern.test(href));
  expect(found, `enlace ${pattern} en ${page.url()}`).toBeTruthy();
  return found!;
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize(DESKTOP);
});

test('inicio de sesión sin infracciones de accesibilidad', async ({ page }) => {
  const problems: string[] = [];
  await visit(page, '/login', problems);
  await page.getByRole('button', { name: 'Ingresar al sistema' }).click();
  await audit(page, '/login con errores', problems);
  expect(problems).toEqual([]);
});

test('pantallas del administrador sin infracciones de accesibilidad', async ({ page }) => {
  test.setTimeout(120_000);
  const problems: string[] = [];
  await signIn(page, ADMIN);
  await audit(page, '/', problems);

  for (const section of ['usuarios', 'buses', 'rutas', 'horarios', 'turnos']) {
    await visit(page, `/${section}`, problems);
    const edit =
      section === 'turnos'
        ? await firstHref(page, /^\/turnos\/(?!nuevo)[^/]+$/)
        : await firstHref(page, /\/editar$/);
    await visit(page, edit, problems, `/${section}/:id`);
    if (section === 'turnos') {
      await page.getByRole('button', { name: 'Asignar pasajeros' }).click();
      await audit(page, '/turnos/:id asignando pasajeros', problems);
    }
    await visit(page, `/${section}/nuevo`, problems);
    await page.locator('main button[type="submit"]').click();
    await audit(page, `/${section}/nuevo con errores`, problems);
  }

  await visit(page, '/asistencia', problems);
  await visit(page, '/reportes', problems);
  await page.getByRole('tab').nth(1).click();
  await audit(page, '/reportes segunda pestaña', problems);
  await visit(page, '/reportes/nuevo', problems);

  await visit(page, '/buses', problems, '/buses (para diálogo)');
  await page
    .getByRole('button', { name: /^Dar de baja bus/ })
    .first()
    .click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await audit(page, 'diálogo de confirmación', problems);

  expect(problems).toEqual([]);
});

test('pantallas del conductor y el colaborador sin infracciones de accesibilidad', async ({
  page,
}) => {
  const problems: string[] = [];
  await signIn(page, DRIVER);
  await audit(page, '/conductor', problems);
  const shift = await firstHref(page, /^\/conductor\/turnos\//);
  await page.goto(shift);
  await audit(page, '/conductor/turnos/:id', problems);
  await visit(page, '/perfil', problems);
  await signOut(page);

  await signIn(page, WORKER);
  await audit(page, '/colaborador', problems);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole('button', { name: 'Abrir menú' }).click();
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  problems.push(...violations.map((violation) => `menú móvil: ${violation.id}`));

  expect(problems).toEqual([]);
});

test('con teclado: saltar al contenido, pestañas, diálogo y título por pantalla', async ({
  page,
}) => {
  await signIn(page, ADMIN);
  await expect(page).toHaveTitle('Dashboard · AIROVA');

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();

  // Al navegar, el foco pasa al contenido nuevo y cambia el título.
  await page.getByRole('link', { name: 'Reportes', exact: true }).press('Enter');
  await expect(page).toHaveTitle('Reportes · AIROVA');
  await expect(page.getByRole('main')).toBeFocused();

  await page.getByRole('tab', { name: 'Asistencia' }).focus();
  await page.keyboard.press('ArrowRight');
  const second = page.getByRole('tab', { name: 'Informes por turno' });
  await expect(second).toBeFocused();
  await expect(second).toHaveAttribute('aria-selected', 'true');
});

test('con teclado: el menú móvil retiene el foco y se cierra con Escape', async ({ page }) => {
  await signIn(page, WORKER);
  await page.setViewportSize({ width: 375, height: 812 });
  const open = page.getByRole('button', { name: 'Abrir menú' });
  await open.press('Enter');

  const menu = page.getByRole('dialog', { name: 'Menú' });
  await expect(menu.getByRole('button', { name: 'Cerrar menú' })).toBeFocused();
  for (let i = 0; i < 5; i += 1) {
    await page.keyboard.press('Tab');
    await expect(menu.locator(':focus')).toHaveCount(1);
  }
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(open).toBeFocused();
});
