// Crea el administrador en la base publicada. Pregunta los secretos sin mostrarlos, para que no
// queden en la pantalla ni en el historial de la terminal. Uso: node scripts/seed-production.mjs
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { askDatabaseUrl, openHiddenPrompt, stop } from './lib/prompt.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const prompt = openHiddenPrompt();
const url = await askDatabaseUrl(prompt);
const host = url.hostname;
if (/^(localhost|127\.|\[::1\])/.test(host)) stop('la cadena apunta a este equipo, no a Neon.');

const password = await prompt.ask('Contraseña nueva del administrador, 12 caracteres o más');
if (password.length < 12) stop('la contraseña tiene menos de 12 caracteres.');
if (/admin|airova/i.test(password)) stop('la contraseña no debe contener "admin" ni "airova".');
if ((await prompt.ask('Repite la contraseña')) !== password) stop('las contraseñas no coinciden.');
prompt.close();

console.log(`Creando el administrador en ${host}…`);
// Las variables del proceso tienen prioridad sobre el .env local y desaparecen al terminar.
const result = spawnSync('npm run db:seed --workspace @airova/api', {
  cwd: root,
  shell: true,
  stdio: 'inherit',
  env: {
    ...process.env,
    DATABASE_URL: url.href,
    SEED_ADMIN_PASSWORD: password,
    SEED_SAMPLE_DATA: 'false',
    NODE_ENV: 'production',
  },
});
process.exit(result.status ?? 1);
