export interface Env {
  NODE_ENV: 'development' | 'test' | 'production';
  DATABASE_URL: string;
  API_PORT: number;
  WEB_ORIGIN: string;
  JWT_ACCESS_SECRET: string;
  JWT_ACCESS_TTL_SECONDS: number;
  REFRESH_TTL_DAYS: number;
  /** Proxys de confianza delante de la API; 0 = ninguno. Define la IP que ve el límite. */
  TRUST_PROXY_HOPS: number;
  /** Ruta de la cookie de sesión; cambia si un proxy publica la API bajo un prefijo. */
  AUTH_COOKIE_PATH: string;
  /** Zona horaria IANA con la que se decide qué es "hoy" (las fechas de los horarios no llevan zona). */
  APP_TIMEZONE: string;
  /** Publica cuentas de prueba de solo lectura y muestra sus credenciales en el login. */
  DEMO_MODE: boolean;
}

/** Convierte duraciones tipo "15m", "1h" o "900" a segundos. */
export function parseDurationSeconds(value: string): number {
  const match = /^(\d+)\s*(s|m|h|d)?$/.exec(value.trim());
  if (!match) throw new Error(`Duración inválida: "${value}" (usa 900, 15m, 1h o 7d)`);
  const unit = { s: 1, m: 60, h: 3600, d: 86400 }[match[2] ?? 's']!;
  return Number(match[1]) * unit;
}

export function validateEnv(raw: Record<string, unknown>): Env {
  const get = (key: string): string | undefined => {
    const value = raw[key];
    return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
  };
  const required = (key: string): string => {
    const value = get(key);
    if (!value) throw new Error(`Falta la variable de entorno ${key}`);
    return value;
  };

  const secret = required('JWT_ACCESS_SECRET');
  if (secret.length < 32) {
    throw new Error('JWT_ACCESS_SECRET debe tener al menos 32 caracteres');
  }

  // Obligatorio: suponer "development" dejaría la cookie de sesión sin Secure en producción.
  const nodeEnv = required('NODE_ENV');
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error(`NODE_ENV inválido: ${nodeEnv}`);
  }

  const port = Number(get('API_PORT') ?? 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('API_PORT debe ser un puerto válido');
  }

  const refreshDays = Number(get('REFRESH_TTL_DAYS') ?? 7);
  if (!Number.isInteger(refreshDays) || refreshDays < 1) {
    throw new Error('REFRESH_TTL_DAYS debe ser un entero positivo');
  }

  const accessTtl = parseDurationSeconds(get('JWT_ACCESS_TTL') ?? '15m');
  if (accessTtl < 60 || accessTtl > 3600) {
    throw new Error('JWT_ACCESS_TTL debe estar entre 1 minuto y 1 hora');
  }

  const proxyHops = Number(get('TRUST_PROXY_HOPS') ?? 0);
  if (!Number.isInteger(proxyHops) || proxyHops < 0 || proxyHops > 5) {
    throw new Error('TRUST_PROXY_HOPS debe ser un entero entre 0 y 5');
  }

  const cookiePath = get('AUTH_COOKIE_PATH') ?? '/auth';
  if (!/^\/[A-Za-z0-9/_-]*$/.test(cookiePath)) {
    throw new Error('AUTH_COOKIE_PATH debe ser una ruta que empiece por /');
  }

  const webOrigin =
    nodeEnv === 'production'
      ? required('WEB_ORIGIN')
      : (get('WEB_ORIGIN') ?? 'http://localhost:5173');

  const timeZone = get('APP_TIMEZONE') ?? 'America/Lima';
  try {
    new Intl.DateTimeFormat('en', { timeZone });
  } catch {
    throw new Error(`APP_TIMEZONE no es una zona horaria válida: "${timeZone}"`);
  }

  const demoMode = get('DEMO_MODE') ?? 'false';
  if (!['true', 'false'].includes(demoMode)) {
    throw new Error('DEMO_MODE debe ser true o false');
  }

  return {
    NODE_ENV: nodeEnv as Env['NODE_ENV'],
    DATABASE_URL: required('DATABASE_URL'),
    API_PORT: port,
    WEB_ORIGIN: webOrigin,
    JWT_ACCESS_SECRET: secret,
    JWT_ACCESS_TTL_SECONDS: accessTtl,
    TRUST_PROXY_HOPS: proxyHops,
    AUTH_COOKIE_PATH: cookiePath,
    REFRESH_TTL_DAYS: refreshDays,
    APP_TIMEZONE: timeZone,
    DEMO_MODE: demoMode === 'true',
  };
}
