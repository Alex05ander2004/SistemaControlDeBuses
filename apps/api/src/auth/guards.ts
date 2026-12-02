import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Role } from '../generated/prisma/client';
import { AuthenticatedRequest, IS_PUBLIC_KEY, ROLES_KEY } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

interface AccessTokenPayload {
  sub: string;
}

const INVALID_SESSION = 'Sesión inválida o expirada';

/**
 * Guard global: toda ruta exige un access token válido salvo las marcadas con @Public().
 * El rol y el estado se leen de la base en cada petición, no del token: degradar o desactivar a un
 * usuario tiene efecto inmediato.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('Sesión requerida');

    let userId: string;
    try {
      userId = (await this.jwt.verifyAsync<AccessTokenPayload>(token)).sub;
    } catch {
      throw new UnauthorizedException(INVALID_SESSION);
    }

    // Fuera del try: un fallo de la base es un 500, no una sesión inválida.
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, status: true },
    });
    if (!user || user.status !== 'ACTIVE') throw new UnauthorizedException(INVALID_SESSION);

    request.user = { id: userId, role: user.role };
    return true;
  }
}

/** Guard global: si el endpoint declara @Roles(), el usuario debe tener uno de ellos. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles || roles.length === 0) return true;

    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!user || !roles.includes(user.role)) {
      throw new ForbiddenException('No tienes permiso para esta acción');
    }
    return true;
  }
}
