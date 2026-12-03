// Crea el administrador en la base publicada. Pregunta los secretos sin mostrarlos, para que no
// queden en la pantalla ni en el historial de la terminal. Uso: node scripts/seed-production.mjs
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const input = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: Boolean(process.stdin.isTTY),
});
input._writeToOutput = () => {}; // Lo que se escribe o pega no se muestra.
const lines = input[Symbol.asyncIterator]();

async function ask(question) {
  process.stdout.write(`${question} (no se muestra): `);
  const { value = '' } = await lines.next();
  process.stdout.write('\n');
  return value.trim();
}

function stop(message) {
  console.error(`No se hizo nada: ${message}`);
  process.exit(1);
}

const url = await ask('Pega la cadena de conexión de Neon y pulsa Enter');
let host = '';
try {
  const parsed = new URL(url);
  if (/^postgres(ql)?:$/.test(parsed.protocol)) host = parsed.hostname;
} catch {
  // Se informa abajo, sin repetir lo escrito.
}
if (!host) stop('eso no es una cadena de conexión de PostgreSQL.');
if (/^(localhost|127\.|\[::1\])/.test(host)) stop('la cadena apunta a este equipo, no a Neon.');
if (host.includes('-pooler')) stop('copia la cadena con "Connection pooling" desactivado.');

const password = await ask('Contraseña nueva del administrador, 12 caracteres o más');
if (password.length < 12) stop('la contraseña tiene menos de 12 caracteres.');
if (/admin|airova/i.test(password)) stop('la contraseña no debe contener "admin" ni "airova".');
if ((await ask('Repite la contraseña')) !== password) stop('las contraseñas no coinciden.');
input.close();

console.log(`Creando el administrador en ${host}…`);
// Las variables del proceso tienen prioridad sobre el .env local y desaparecen al terminar.
const result = spawnSync('npm run db:seed --workspace @airova/api', {
  cwd: root,
  shell: true,
  stdio: 'inherit',
  env: {
    ...process.env,
    DATABASE_URL: url,
    SEED_ADMIN_PASSWORD: password,
    SEED_SAMPLE_DATA: 'false',
    NODE_ENV: 'production',
  },
});
process.exit(result.status ?? 1);
