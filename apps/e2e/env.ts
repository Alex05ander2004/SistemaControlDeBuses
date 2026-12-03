/** Puertos y datos del entorno desechable. Distintos de los de desarrollo para no chocar. */
export const API_URL = 'http://localhost:3101';
export const WEB_URL = 'http://localhost:5174';
export const TIME_ZONE = 'America/Lima';

// Valores de prueba: la base se crea en memoria en cada ejecución y se descarta al terminar.
export const ADMIN = { username: 'admin', password: 'Clave-e2e-administrador-1' };
export const SAMPLE_PASSWORD = 'Clave-e2e-ejemplo-2';
export const DRIVER = { username: 'conductor', password: SAMPLE_PASSWORD };
export const WORKER = { username: 'colaborador', password: SAMPLE_PASSWORD };
