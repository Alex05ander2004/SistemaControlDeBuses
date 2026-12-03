import type { Role } from '../generated/prisma/client';

/**
 * Cuentas de la demostración pública. La contraseña no es un secreto: se muestra en el login.
 * Lo que las protege es que solo pueden leer (ver JwtAuthGuard).
 */
export const DEMO_PASSWORD = 'Prueba-publica-2026';

export const DEMO_ACCOUNTS: { role: Role; username: string; fullName: string; dni: string }[] = [
  { role: 'ADMIN', username: 'demo.admin', fullName: 'Admin de Prueba', dni: '99000001' },
  { role: 'DRIVER', username: 'demo.conductor', fullName: 'Mario Silva', dni: '99000002' },
  { role: 'WORKER', username: 'demo.colaborador', fullName: 'Elena Paredes', dni: '99000003' },
];
