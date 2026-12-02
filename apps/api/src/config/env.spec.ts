import { validateEnv } from './env';

const base = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://x',
  JWT_ACCESS_SECRET: 'secreto-de-pruebas-con-mas-de-32-caracteres',
};

describe('validateEnv', () => {
  it('aplica los valores por defecto', () => {
    expect(validateEnv(base)).toMatchObject({
      JWT_ACCESS_TTL_SECONDS: 900,
      TRUST_PROXY_HOPS: 0,
      AUTH_COOKIE_PATH: '/auth',
      WEB_ORIGIN: 'http://localhost:5173',
    });
  });

  it.each([
    ['sin NODE_ENV', { NODE_ENV: '' }, /NODE_ENV/],
    ['en producción sin WEB_ORIGIN', { NODE_ENV: 'production' }, /WEB_ORIGIN/],
    ['con un token de 30 s', { JWT_ACCESS_TTL: '30s' }, /JWT_ACCESS_TTL/],
    ['con un token de 1 día', { JWT_ACCESS_TTL: '1d' }, /JWT_ACCESS_TTL/],
    ['con saltos de proxy inválidos', { TRUST_PROXY_HOPS: 'true' }, /TRUST_PROXY_HOPS/],
    ['con una ruta de cookie inválida', { AUTH_COOKIE_PATH: 'auth' }, /AUTH_COOKIE_PATH/],
  ])('falla %s', (_name, override, message) => {
    expect(() => validateEnv({ ...base, ...override })).toThrow(message);
  });
});
