// API sobre una base desechable: PostgreSQL embebido (PGlite) con las migraciones y el seed reales.
// No necesita Docker y no toca la base de desarrollo.
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const apiDir = path.join(root, 'apps/api');
const DB_PORT = 5499;

const db = await PGlite.create();
const migrations = path.join(apiDir, 'prisma/migrations');
for (const entry of readdirSync(migrations, { withFileTypes: true })
  .filter((item) => item.isDirectory())
  .map((item) => item.name)
  .sort()) {
  await db.exec(readFileSync(path.join(migrations, entry, 'migration.sql'), 'utf8'));
}
await new PGLiteSocketServer({ db, port: DB_PORT, host: '127.0.0.1' }).start();

// Todo explícito: así nada se hereda del .env de desarrollo.
const env = {
  ...process.env,
  NODE_ENV: 'test',
  THROTTLE_DISABLED: 'true',
  DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:${DB_PORT}/postgres?sslmode=disable`,
  DATABASE_POOL_MAX: '1',
  JWT_ACCESS_SECRET: 'secreto-e2e-desechable-con-mas-de-32-caracteres',
  JWT_ACCESS_TTL: '15m',
  REFRESH_TTL_DAYS: '1',
  TRUST_PROXY_HOPS: '0',
  AUTH_COOKIE_PATH: '/auth',
};

const run = (command, args, options) => spawn(command, args, { stdio: 'inherit', env, ...options });

const seed = run('npm run db:seed', [], { cwd: apiDir, shell: true });
seed.on('exit', (code) => {
  if (code !== 0) process.exit(code ?? 1);
  run(process.execPath, ['dist/main'], { cwd: apiDir }).on('exit', (status) =>
    process.exit(status ?? 1),
  );
});
