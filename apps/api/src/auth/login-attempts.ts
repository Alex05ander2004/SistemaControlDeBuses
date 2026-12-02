import { Injectable } from '@nestjs/common';

export const MAX_LOGIN_ATTEMPTS = 10;
export const LOGIN_WINDOW_MS = 15 * 60_000;
const MAX_TRACKED = 10_000;

export type AttemptResult = 'allowed' | 'blocked' | 'just-blocked';

/**
 * Límite de intentos por cuenta (el límite por IP no frena un ataque repartido entre varias).
 * Vive en memoria: vale para una sola instancia de la API y se reinicia con ella.
 */
@Injectable()
export class LoginAttempts {
  private readonly entries = new Map<string, { count: number; resetAt: number }>();

  /** Cuenta el intento antes de comprobar la contraseña, para que las ráfagas no se cuelen. */
  consume(key: string, now = Date.now()): AttemptResult {
    let entry = this.entries.get(key);
    if (!entry || entry.resetAt <= now) {
      this.makeRoom(now);
      entry = { count: 0, resetAt: now + LOGIN_WINDOW_MS };
      this.entries.set(key, entry);
    }
    entry.count += 1;
    if (entry.count <= MAX_LOGIN_ATTEMPTS) return 'allowed';
    return entry.count === MAX_LOGIN_ATTEMPTS + 1 ? 'just-blocked' : 'blocked';
  }

  reset(key: string) {
    this.entries.delete(key);
  }

  private makeRoom(now: number) {
    if (this.entries.size < MAX_TRACKED) return;
    for (const [key, entry] of this.entries) {
      if (entry.resetAt <= now) this.entries.delete(key);
    }
    // Si todas siguen vigentes se descarta la más antigua.
    if (this.entries.size >= MAX_TRACKED) {
      this.entries.delete(this.entries.keys().next().value!);
    }
  }
}
