import type { Prisma } from '../generated/prisma/client';
import type { PrismaService } from '../prisma/prisma.service';

export type Tx = Prisma.TransactionClient;

/**
 * Candados de base de datos (`pg_advisory_xact_lock`).
 * - SHIFTS: todo lo que lee o escribe turnos, pasajeros o los recursos que un turno usa.
 * - USERS: cambios de rol o estado (regla del último administrador).
 */
export const LOCKS = { SHIFTS: 424242, USERS: 424243 } as const;
export type LockKey = (typeof LOCKS)[keyof typeof LOCKS];

/**
 * Ejecuta `fn` en una transacción con los candados tomados, de modo que comprobar y escribir ocurra
 * sin que otra petición cambie nada en medio. Dentro de `fn` se usa solo `tx`.
 */
export function withLocks<T>(
  prisma: PrismaService,
  keys: LockKey[],
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      // Siempre en el mismo orden para no provocar interbloqueos.
      for (const key of [...keys].sort((a, b) => a - b)) {
        await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(${key})`);
      }
      return fn(tx);
    },
    // Con varias peticiones en cola por el candado, los 2 s / 5 s por defecto quedan cortos.
    { maxWait: 10_000, timeout: 15_000 },
  );
}
