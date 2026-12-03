// Copia de seguridad de la base publicada, comprobada restaurándola.
//   node scripts/db-backup.mjs                     crea una copia y la verifica
//   node scripts/db-backup.mjs verify <archivo>    vuelve a verificar una copia
//   node scripts/db-backup.mjs restore <archivo>   la restaura en una base VACÍA
// Usa las herramientas de PostgreSQL instaladas (o PG_BIN). La cadena se pide sin mostrarla.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { askDatabaseUrl, openHiddenPrompt, stop } from './lib/prompt.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = process.platform === 'win32' ? '.exe' : '';

function findBin() {
  const windows = 'C:/Program Files/PostgreSQL';
  const installed = existsSync(windows)
    ? readdirSync(windows)
        .sort((a, b) => Number(b) - Number(a))
        .map((version) => path.join(windows, version, 'bin'))
    : [];
  const candidates = [process.env.PG_BIN, ...installed, ...process.env.PATH.split(path.delimiter)];
  const found = candidates.find((dir) => dir && existsSync(path.join(dir, `pg_dump${exe}`)));
  if (!found) stop('no encuentro pg_dump. Instala PostgreSQL o define PG_BIN.');
  return found;
}
const bin = findBin();

function run(tool, args, env = {}, options = {}) {
  const result = spawnSync(path.join(bin, tool + exe), args, {
    encoding: 'utf8',
    // Mensajes en inglés: los traducidos llegan con las tildes rotas en Windows.
    env: { ...process.env, PGCLIENTENCODING: 'UTF8', LC_MESSAGES: 'C', ...env },
    maxBuffer: 64 * 1024 * 1024,
    ...options,
  });
  if (result.status !== 0) {
    throw new Error(`${tool} falló: ${(result.stderr || result.error?.message || '').trim()}`);
  }
  return result.stdout ?? '';
}

/** Datos de conexión como variables: así la contraseña no aparece en la línea de órdenes. */
function connectionEnv(url) {
  const env = {
    PGHOST: url.hostname,
    PGPORT: url.port || '5432',
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
  };
  const sslmode = url.searchParams.get('sslmode');
  const binding = url.searchParams.get('channel_binding');
  if (sslmode) env.PGSSLMODE = sslmode;
  if (binding) env.PGCHANNELBINDING = binding;
  return env;
}

const query = (env, sql) =>
  run('psql', ['-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', sql], env);

/** Restaura la copia en la base indicada, en una sola transacción: o entra todo o nada. */
function restoreInto(env, file, workDir) {
  const script = path.join(workDir, 'restore.sql');
  run('pg_restore', ['--no-owner', '--no-privileges', '-f', script, file]);
  // Fuera lo que un PostgreSQL corriente rechaza: el ajuste que añade pg_restore 17 o posterior
  // para servidores antiguos, y la marca interna `pg_attver` que Neon pone en cada columna.
  const sql = readFileSync(script, 'utf8')
    .replace(/^SET transaction_timeout = 0;\r?$/m, '')
    .replace(/^ALTER TABLE ONLY .+ ALTER COLUMN .+ SET \(pg_attver=\d+\);\r?$/gm, '');
  writeFileSync(script, sql);
  run('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '--single-transaction', '-f', script], env);
}

const freePort = () =>
  new Promise((resolve) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

/** Levanta un PostgreSQL aparte, restaura ahí la copia, cuenta las filas y lo borra todo. */
async function verify(file) {
  const workDir = mkdtempSync(path.join(tmpdir(), 'airova-verify-'));
  const data = path.join(workDir, 'data');
  const password = randomBytes(24).toString('hex');
  const passwordFile = path.join(workDir, 'pw');
  let started = false;
  try {
    writeFileSync(passwordFile, password);
    run('initdb', [
      '-D',
      data,
      '-U',
      'postgres',
      '-E',
      'UTF8',
      '--no-locale',
      '--auth=scram-sha-256',
      `--pwfile=${passwordFile}`,
    ]);
    const port = await freePort();
    // Sin capturar la salida: el servidor la heredaría y la orden no terminaría nunca.
    run(
      'pg_ctl',
      [
        '-D',
        data,
        '-w',
        '-l',
        path.join(workDir, 'server.log'),
        '-o',
        `-p ${port} -c listen_addresses=127.0.0.1`,
        'start',
      ],
      {},
      { stdio: 'ignore' },
    );
    started = true;
    const env = {
      PGHOST: '127.0.0.1',
      PGPORT: String(port),
      PGUSER: 'postgres',
      PGPASSWORD: password,
      PGDATABASE: 'postgres',
      PGSSLMODE: 'disable',
    };
    restoreInto(env, file, workDir);

    const tables = query(env, "select tablename from pg_tables where schemaname = 'public'")
      .split(/\r?\n/)
      .filter(Boolean)
      .sort();
    const counts = Object.fromEntries(
      tables.map((name) => [name, Number(query(env, `select count(*) from "${name}"`))]),
    );
    const expected = readdirSync(path.join(root, 'apps/api/prisma/migrations'), {
      withFileTypes: true,
    }).filter((entry) => entry.isDirectory()).length;
    if (!counts.users) throw new Error('la copia restaurada no tiene usuarios');
    if (counts._prisma_migrations < expected) {
      throw new Error(`la copia tiene ${counts._prisma_migrations} migraciones de ${expected}`);
    }
    return counts;
  } finally {
    if (started) {
      run('pg_ctl', ['-D', data, '-w', '-m', 'immediate', 'stop'], {}, { stdio: 'ignore' });
    }
    rmSync(workDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
}

async function check(file) {
  if (!file || !existsSync(file)) stop('indica el archivo de la copia.');
  console.log('Comprobando que se puede restaurar…');
  const counts = await verify(file);
  console.log('Copia verificada. Filas restauradas:');
  for (const [table, count] of Object.entries(counts)) console.log(`  ${table}: ${count}`);
}

async function backup() {
  const prompt = openHiddenPrompt();
  const url = await askDatabaseUrl(prompt);
  prompt.close();

  const folder = process.env.BACKUP_DIR ?? path.join(homedir(), 'airova-backups');
  mkdirSync(folder, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const file = path.join(folder, `airova-${stamp}.dump`);

  console.log('Copiando la base…');
  try {
    run(
      'pg_dump',
      ['--format=custom', '--no-owner', '--no-privileges', '-f', file],
      connectionEnv(url),
    );
  } catch (error) {
    rmSync(file, { force: true });
    throw error;
  }
  console.log(`Copia guardada (${Math.ceil(statSync(file).size / 1024)} KB): ${file}`);
  await check(file);
  console.log('Contiene datos personales: no la subas al repositorio ni la compartas.');
}

async function restore(file) {
  if (!file || !existsSync(file)) stop('indica el archivo de la copia que quieres restaurar.');
  const prompt = openHiddenPrompt();
  const url = await askDatabaseUrl(prompt);
  prompt.close();

  const env = connectionEnv(url);
  const existing = Number(query(env, "select count(*) from pg_tables where schemaname = 'public'"));
  if (existing) {
    stop(`la base de destino ya tiene ${existing} tablas. Restaura en una base nueva y vacía.`);
  }
  const workDir = mkdtempSync(path.join(tmpdir(), 'airova-restore-'));
  try {
    console.log(`Restaurando en ${url.hostname}…`);
    restoreInto(env, file, workDir);
    console.log(`Restaurada. Usuarios: ${query(env, 'select count(*) from users').trim()}`);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

const [command, argument] = process.argv.slice(2);
try {
  if (!command) await backup();
  else if (command === 'verify') await check(argument);
  else if (command === 'restore') await restore(argument);
  else stop('uso: node scripts/db-backup.mjs [verify <archivo> | restore <archivo>]');
} catch (error) {
  console.error(`Error: ${error.message}`);
  process.exit(1);
}
