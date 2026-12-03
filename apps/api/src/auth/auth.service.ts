import { HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import { AuditService } from '../common/audit.service';
import type { Env } from '../config/env';
import { DemoService } from '../demo/demo.service';
import { PrismaService } from '../prisma/prisma.service';
import { toUserDto, UserDto, UsersService } from '../users/users.service';
import type { Prisma, User } from '../generated/prisma/client';
import { LoginAttempts } from './login-attempts';

export interface SessionResult {
  accessToken: string;
  user: UserDto;
  refreshToken: string;
  refreshExpiresAt: Date;
}

const INVALID_CREDENTIALS = 'Usuario o contraseña incorrectos';
const INVALID_SESSION = 'Sesión inválida o expirada';

/** Un token recién rotado puede llegar de nuevo por una carrera legítima (dos pestañas, doble efecto). */
const REUSE_GRACE_MS = 10_000;

/** Reutilización dentro del margen de gracia: se rechaza sin cerrar las demás sesiones ni borrar la cookie. */
export class RefreshRaceException extends UnauthorizedException {}

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  // Hash falso para que el tiempo de respuesta no revele si el usuario existe.
  private dummyHash?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
    private readonly audit: AuditService,
    private readonly attempts: LoginAttempts,
    private readonly demo: DemoService,
  ) {}

  async login(login: string, password: string): Promise<SessionResult> {
    const user = await this.users.findByLogin(login.trim());
    // Se limita igual exista o no la cuenta, para no revelar cuáles existen.
    const key = user ? `id:${user.id}` : `login:${login.trim().toLowerCase()}`;
    // Una cuenta con contraseña pública no se bloquea: cualquiera podría dejarla inservible.
    // El límite por IP sigue valiendo.
    const attempt = user?.isDemo && this.demo.enabled ? 'allowed' : this.attempts.consume(key);
    if (attempt !== 'allowed') {
      if (attempt === 'just-blocked') await this.recordAccess('LOGIN_BLOCKED', user?.id);
      throw new HttpException(
        'Demasiados intentos para esta cuenta. Espera unos minutos',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const hash = user?.passwordHash ?? (await this.getDummyHash());
    const valid = await argon2.verify(hash, password).catch(() => false);

    if (!user || !valid || user.status !== 'ACTIVE' || (user.isDemo && !this.demo.enabled)) {
      // No se guarda lo escrito como usuario: a veces es la contraseña.
      await this.recordAccess('LOGIN_FAILED', user?.id);
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }
    this.attempts.reset(key);
    if (user.isDemo) await this.demo.ensureData();
    const session = await this.issueSession(user);
    await this.recordAccess('LOGIN_SUCCEEDED', user.id);
    return session;
  }

  /** Rota el refresh token: el usado queda revocado y se emite uno nuevo. */
  async refresh(rawToken: string | undefined): Promise<SessionResult> {
    if (!rawToken) throw new UnauthorizedException(INVALID_SESSION);

    const record = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(rawToken) },
      include: { user: true },
    });
    if (!record) throw new UnauthorizedException(INVALID_SESSION);

    if (record.revokedAt) {
      // Cerrado a propósito (logout, contraseña restablecida, cuenta desactivada): solo se rechaza.
      if (!record.rotatedAt) throw new UnauthorizedException(INVALID_SESSION);
      if (Date.now() - record.rotatedAt.getTime() < REUSE_GRACE_MS) {
        throw new RefreshRaceException(INVALID_SESSION);
      }
      // Reutilizar un token ya canjeado indica un posible robo: se cierran todas las sesiones.
      await this.revokeAllForUser(record.userId);
      await this.recordAccess('REFRESH_REUSE_DETECTED', record.userId);
      throw new UnauthorizedException(INVALID_SESSION);
    }
    if (
      record.expiresAt <= new Date() ||
      record.user.status !== 'ACTIVE' ||
      (record.user.isDemo && !this.demo.enabled)
    ) {
      throw new UnauthorizedException(INVALID_SESSION);
    }
    // Fuera de la transacción: preparar la demostración abre la suya.
    if (record.user.isDemo) await this.demo.ensureData();

    // Canjear y emitir van juntos: si algo falla, el token anterior sigue siendo válido.
    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const claimed = await tx.refreshToken.updateMany({
        where: { id: record.id, revokedAt: null },
        data: { revokedAt: now, rotatedAt: now },
      });
      // Otra petición rotó el mismo token en este instante: carrera benigna.
      if (claimed.count === 0) throw new RefreshRaceException(INVALID_SESSION);
      return this.issueSession(record.user, tx);
    });
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: hashToken(rawToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async me(userId: string): Promise<UserDto> {
    const user = await this.users.findById(userId);
    if (!user || user.status !== 'ACTIVE') throw new UnauthorizedException(INVALID_SESSION);
    return toUserDto(user);
  }

  private recordAccess(action: string, userId?: string) {
    return this.audit.record({
      userId: userId ?? null,
      action,
      entity: 'User',
      entityId: userId,
    });
  }

  private revokeAllForUser(userId: string) {
    return this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async issueSession(
    user: User,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<SessionResult> {
    const refreshToken = randomBytes(48).toString('base64url');
    const refreshExpiresAt = new Date(
      Date.now() + this.config.get('REFRESH_TTL_DAYS', { infer: true }) * 86_400_000,
    );

    await db.refreshToken.create({
      data: { userId: user.id, tokenHash: hashToken(refreshToken), expiresAt: refreshExpiresAt },
    });
    const accessToken = await this.jwt.signAsync({ sub: user.id, role: user.role });

    return { accessToken, user: toUserDto(user), refreshToken, refreshExpiresAt };
  }

  private getDummyHash() {
    this.dummyHash ??= argon2.hash('airova-dummy-password');
    return this.dummyHash;
  }
}
