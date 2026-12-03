// Comprueba un despliegue desde fuera, sin credenciales reales.
// Uso: node scripts/verify-deploy.mjs https://airova-buses-web.onrender.com
const site = process.argv[2]?.replace(/\/$/, '');
if (!site) {
  console.error('Uso: node scripts/verify-deploy.mjs <dirección de la web>');
  process.exit(2);
}

// El plan gratuito tarda cerca de un minuto en despertar la API.
const call = (path, init) =>
  fetch(site + path, { signal: AbortSignal.timeout(120_000), redirect: 'manual', ...init });

let failures = 0;
async function check(name, run) {
  try {
    const problem = await run();
    if (problem) throw new Error(problem);
    console.log(`OK     ${name}`);
  } catch (error) {
    failures += 1;
    console.log(`FALLA  ${name}: ${error.message}`);
  }
}

const expectStatus = (res, status) =>
  res.status === status ? null : `respondió ${res.status}, se esperaba ${status}`;

await check('la web carga', async () => {
  const res = await call('/');
  return expectStatus(res, 200) ?? ((await res.text()).includes('AIROVA') ? null : 'no es AIROVA');
});

await check('una ruta interna devuelve la aplicación', async () => {
  const res = await call('/buses');
  return expectStatus(res, 200) ?? ((await res.text()).includes('id="root"') ? null : 'sin app');
});

await check('la web envía las cabeceras de seguridad', async () => {
  const { headers } = await call('/');
  const missing = ['content-security-policy', 'x-content-type-options'].filter(
    (name) => !headers.has(name),
  );
  return missing.length ? `faltan ${missing.join(', ')}` : null;
});

await check('la API responde bajo /api', async () => {
  const res = await call('/api/health/live');
  return expectStatus(res, 200) ?? ((await res.json()).status === 'ok' ? null : 'no es la API');
});

await check('la API llega a la base de datos', async () =>
  expectStatus(await call('/api/health'), 200),
);

await check('las respuestas de la API no se guardan en caché', async () => {
  const value = (await call('/api/health')).headers.get('cache-control');
  return value?.includes('no-store') ? null : `Cache-Control: ${value}`;
});

await check('los envíos (POST) pasan por el reenvío', async () => {
  const res = await call('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: site },
    body: JSON.stringify({ username: 'comprobacion-despliegue', password: 'no-existe-1234' }),
  });
  return expectStatus(res, 401);
});

await check('sin sesión no se accede a datos', async () =>
  expectStatus(await call('/api/dashboard'), 401),
);

console.log(failures ? `\n${failures} comprobaciones fallaron.` : '\nTodo correcto.');
console.log('Falta a mano: inicia sesión, recarga la página y confirma que sigues dentro.');
process.exitCode = failures ? 1 : 0;
