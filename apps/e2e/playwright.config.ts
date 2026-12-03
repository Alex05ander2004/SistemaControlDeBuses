import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { ADMIN, API_URL, SAMPLE_PASSWORD, TIME_ZONE, WEB_URL } from './env';

const root = path.resolve(__dirname, '../..');

export default defineConfig({
  testDir: './tests',
  // Todas las pruebas comparten una base: van de una en una.
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: WEB_URL,
    timezoneId: TIME_ZONE,
    locale: 'es-PE',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'navegador',
      // Se usa el navegador ya instalado (Edge en Windows, Chrome en CI): no descarga ninguno.
      use: {
        ...devices['Desktop Chrome'],
        channel: process.env.E2E_BROWSER_CHANNEL ?? (process.env.CI ? 'chrome' : 'msedge'),
      },
    },
  ],
  webServer: [
    {
      command: 'npm run build --workspace @airova/api && node apps/e2e/server/start-api.mjs',
      cwd: root,
      url: `${API_URL}/health`,
      timeout: 240_000,
      env: {
        API_PORT: new URL(API_URL).port,
        WEB_ORIGIN: WEB_URL,
        APP_TIMEZONE: TIME_ZONE,
        SEED_ADMIN_USERNAME: ADMIN.username,
        SEED_ADMIN_EMAIL: 'admin@airova.local',
        SEED_ADMIN_PASSWORD: ADMIN.password,
        SEED_SAMPLE_DATA: 'true',
        SEED_SAMPLE_PASSWORD: SAMPLE_PASSWORD,
      },
    },
    {
      // Se prueba el paquete de producción, no el servidor de desarrollo.
      command: `npm run build --workspace @airova/web && npm run preview --workspace @airova/web -- --port ${new URL(WEB_URL).port} --strictPort`,
      cwd: root,
      url: WEB_URL,
      timeout: 240_000,
      env: { VITE_API_URL: API_URL, VITE_MOCK_AUTH: 'false' },
    },
  ],
});
