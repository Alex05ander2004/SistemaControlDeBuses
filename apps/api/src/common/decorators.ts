import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import type { Role } from '../generated/prisma/client';

export const IS_PUBLIC_KEY = 'isPublic';
export const ROLES_KEY = 'roles';

/** Marca un endpoint como accesible sin sesión. Por defecto todo exige autenticación. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Restringe un endpoint a los roles indicados. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

export const DEMO_WRITES_KEY = 'demoWrites';

/** Las cuentas de demostración solo leen; esto permite a ciertos roles usar además un endpoint. */
export const AllowDemo = (...roles: Role[]) => SetMetadata(DEMO_WRITES_KEY, roles);

export interface AuthenticatedUser {
  id: string;
  role: Role;
  isDemo: boolean;
}

export type AuthenticatedRequest = Request & { user: AuthenticatedUser };

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
