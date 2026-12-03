import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { ConfigService } from '@nestjs/config';
import { dateOnly, todayIn } from '../common/dates';
import { weakPasswordReason } from '../common/password-policy';
import { AuditService } from '../common/audit.service';
import { LOCKS, withLocks, type Tx } from '../common/locks';
import { upcomingShifts } from '../common/upcoming';
import type { Env } from '../config/env';
import type { Paginated } from '../common/pagination';
import type { Prisma, Role, Sex, User, UserStatus } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateUserDto, ListUsersQuery, UpdateUserDto } from './users.dto';

export const AGE_MIN = 18;
export const AGE_MAX = 60;

/** Datos mínimos de un usuario, los que viajan en la sesión. */
export interface UserDto {
  id: string;
  fullName: string;
  username: string;
  email: string;
  role: Role;
  status: UserStatus;
  isDemo: boolean;
}

/** Ficha completa para la gestión de usuarios. Nunca incluye passwordHash. */
export interface UserDetailDto extends UserDto {
  dni: string;
  birthDate: string;
  sex: Sex;
  phone: string | null;
  address: string | null;
  createdAt: string;
}

export function toUserDto(user: User): UserDto {
  return {
    id: user.id,
    fullName: user.fullName,
    username: user.username,
    email: user.email,
    role: user.role,
    status: user.status,
    isDemo: user.isDemo,
  };
}

export function toUserDetail(user: User): UserDetailDto {
  return {
    ...toUserDto(user),
    dni: user.dni,
    birthDate: user.birthDate.toISOString().slice(0, 10),
    sex: user.sex,
    phone: user.phone,
    address: user.address,
    createdAt: user.createdAt.toISOString(),
  };
}

export function ageOn(birthDate: Date, today = new Date()): number {
  let age = today.getUTCFullYear() - birthDate.getUTCFullYear();
  const beforeBirthday =
    today.getUTCMonth() < birthDate.getUTCMonth() ||
    (today.getUTCMonth() === birthDate.getUTCMonth() &&
      today.getUTCDate() < birthDate.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

/** `today` es la fecha de hoy en la zona de la app: la misma con la que la web calcula la edad. */
function parseBirthDate(value: string, today: string): Date {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new BadRequestException('birthDate no es una fecha válida');
  }
  const age = ageOn(date, dateOnly(today));
  if (age < AGE_MIN || age > AGE_MAX) {
    throw new BadRequestException(`La edad debe estar entre ${AGE_MIN} y ${AGE_MAX} años`);
  }
  return date;
}

function assertStrongPassword(password: string, username: string) {
  const reason = weakPasswordReason(password, username);
  if (reason) throw new BadRequestException(reason);
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private today() {
    return todayIn(this.config.get('APP_TIMEZONE', { infer: true }));
  }

  private upcoming() {
    return upcomingShifts(this.config.get('APP_TIMEZONE', { infer: true }));
  }

  findById(id: string) {
    return this.prisma.user.findUnique({ where: { id } });
  }

  /** Busca por usuario o correo, sin distinguir mayúsculas. */
  findByLogin(login: string) {
    return this.prisma.user.findFirst({
      where: {
        OR: [
          { username: { equals: login, mode: 'insensitive' } },
          { email: { equals: login, mode: 'insensitive' } },
        ],
      },
    });
  }

  /** Una cuenta de prueba solo ve usuarios de prueba: nunca los datos de personas reales. */
  async list(query: ListUsersQuery, onlyDemo = false): Promise<Paginated<UserDetailDto>> {
    const where: Prisma.UserWhereInput = {
      ...(onlyDemo && { isDemo: true }),
      ...(query.role && { role: query.role }),
      ...(query.status && { status: query.status }),
      ...(query.search && {
        OR: [
          { fullName: { contains: query.search, mode: 'insensitive' } },
          { username: { contains: query.search, mode: 'insensitive' } },
          { email: { contains: query.search, mode: 'insensitive' } },
          { dni: { contains: query.search, mode: 'insensitive' } },
        ],
      }),
    };

    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);

    return { items: users.map(toUserDetail), total, page: query.page, pageSize: query.pageSize };
  }

  async get(id: string, onlyDemo = false): Promise<UserDetailDto> {
    const user = await this.findById(id);
    if (!user || (onlyDemo && !user.isDemo)) throw new NotFoundException('Usuario no encontrado');
    return toUserDetail(user);
  }

  async create(dto: CreateUserDto, actorId: string): Promise<UserDetailDto> {
    const birthDate = parseBirthDate(dto.birthDate, this.today());
    const username = dto.username.toLowerCase();
    const email = dto.email.toLowerCase();
    assertStrongPassword(dto.password, username);
    await this.assertUnique({ username, email, dni: dto.dni });

    const user = await this.prisma.user.create({
      data: {
        fullName: dto.fullName,
        username,
        email,
        passwordHash: await argon2.hash(dto.password),
        dni: dto.dni,
        birthDate,
        sex: dto.sex,
        phone: dto.phone ?? null,
        address: dto.address ?? null,
        role: dto.role,
        status: dto.status ?? 'ACTIVE',
      },
    });

    await this.audit.record({
      userId: actorId,
      action: 'USER_CREATED',
      entity: 'User',
      entityId: user.id,
      changes: { username: user.username, role: user.role },
    });
    return toUserDetail(user);
  }

  async update(id: string, dto: UpdateUserDto, actorId: string): Promise<UserDetailDto> {
    const current = await this.findById(id);
    if (!current) throw new NotFoundException('Usuario no encontrado');

    const nextRole = dto.role ?? current.role;
    const nextStatus = dto.status ?? current.status;
    const changesAccess = nextRole !== current.role || nextStatus !== current.status;
    // Nadie cambia su propio rol ni su propio estado, en ningún sentido.
    if (id === actorId && changesAccess) {
      throw new ForbiddenException('No puedes cambiar tu propio rol ni el estado de tu cuenta');
    }

    const username = dto.username?.toLowerCase();
    const email = dto.email?.toLowerCase();
    if (dto.password !== undefined) {
      assertStrongPassword(dto.password, username ?? current.username);
    }
    await this.assertUnique({ username, email, dni: dto.dni }, id);

    const data: Prisma.UserUpdateInput = {
      ...(dto.fullName !== undefined && { fullName: dto.fullName }),
      ...(username !== undefined && { username }),
      ...(email !== undefined && { email }),
      ...(dto.dni !== undefined && { dni: dto.dni }),
      ...(dto.birthDate !== undefined && {
        birthDate: parseBirthDate(dto.birthDate, this.today()),
      }),
      ...(dto.sex !== undefined && { sex: dto.sex }),
      ...(dto.phone !== undefined && { phone: dto.phone }),
      ...(dto.address !== undefined && { address: dto.address }),
      ...(dto.role !== undefined && { role: dto.role }),
      ...(dto.status !== undefined && { status: dto.status }),
      ...(dto.password !== undefined && { passwordHash: await argon2.hash(dto.password) }),
    };

    const user =
      dto.role === undefined && dto.status === undefined
        ? await this.prisma.user.update({ where: { id }, data })
        : await this.updateAccess(id, data);

    // Desactivar o cambiar la contraseña cierra las sesiones abiertas del usuario.
    if (dto.password !== undefined || (dto.status === 'INACTIVE' && current.status === 'ACTIVE')) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await this.audit.record({
      userId: actorId,
      action:
        dto.status !== undefined && dto.status !== current.status
          ? 'USER_STATUS_CHANGED'
          : 'USER_UPDATED',
      entity: 'User',
      entityId: id,
      // Solo nombres de campos: nunca valores, para no registrar la contraseña.
      changes: { fields: Object.keys(data) },
    });
    return toUserDetail(user);
  }

  private async assertUnique(
    fields: { username?: string; email?: string; dni?: string },
    excludeId?: string,
  ) {
    const conditions: Prisma.UserWhereInput[] = [
      ...(fields.username
        ? [{ username: { equals: fields.username, mode: 'insensitive' as const } }]
        : []),
      ...(fields.email ? [{ email: { equals: fields.email, mode: 'insensitive' as const } }] : []),
      ...(fields.dni ? [{ dni: fields.dni }] : []),
    ];
    if (conditions.length === 0) return;

    const clashes = await this.prisma.user.findMany({
      where: { OR: conditions, ...(excludeId && { id: { not: excludeId } }) },
    });

    const problems: string[] = [];
    if (fields.username && clashes.some((u) => u.username.toLowerCase() === fields.username))
      problems.push('El usuario ya está en uso');
    if (fields.email && clashes.some((u) => u.email.toLowerCase() === fields.email))
      problems.push('El correo ya está registrado');
    if (fields.dni && clashes.some((u) => u.dni === fields.dni))
      problems.push('El DNI ya está registrado');
    if (problems.length > 0) throw new ConflictException(problems.join('. '));
  }

  /**
   * Actualiza rol o estado bajo candado: las comprobaciones (último administrador, turnos del
   * conductor, viajes del colaborador) y la escritura ocurren juntas.
   */
  private updateAccess(id: string, data: Prisma.UserUpdateInput): Promise<User> {
    return withLocks(this.prisma, [LOCKS.SHIFTS, LOCKS.USERS], async (tx) => {
      const current = await tx.user.findUnique({ where: { id } });
      if (!current) throw new NotFoundException('Usuario no encontrado');

      const role = data.role ?? current.role;
      const status = data.status ?? current.status;
      const deactivated = status !== 'ACTIVE' && current.status === 'ACTIVE';
      const leaves = (kind: Role) => current.role === kind && (role !== kind || deactivated);

      if (leaves('DRIVER')) await this.assertNoUpcomingDriving(tx, id);
      if (leaves('WORKER')) await this.assertNoUpcomingRides(tx, id);

      if (leaves('ADMIN') && current.status === 'ACTIVE') {
        const others = await tx.user.count({
          where: { role: 'ADMIN', status: 'ACTIVE', id: { not: id } },
        });
        if (others === 0) {
          throw new ForbiddenException('Debe quedar al menos un administrador activo');
        }
      }
      return tx.user.update({ where: { id }, data });
    });
  }

  private async assertNoUpcomingDriving(tx: Tx, driverId: string) {
    const shifts = await tx.shift.count({ where: { driverId, ...this.upcoming() } });
    if (shifts > 0) {
      throw new ConflictException(
        `El conductor tiene ${shifts} ${shifts === 1 ? 'turno activo' : 'turnos activos'} desde hoy: reasígnalos primero`,
      );
    }
  }

  /** Solo cuentan los viajes sin marcar: uno ya marcado no se puede quitar del turno. */
  private async assertNoUpcomingRides(tx: Tx, workerId: string) {
    const rides = await tx.shiftPassenger.count({
      where: { workerId, attendance: 'PENDING', shift: this.upcoming() },
    });
    if (rides > 0) {
      throw new ConflictException(
        `El colaborador está asignado a ${rides} ${rides === 1 ? 'turno próximo' : 'turnos próximos'}: quítalo de esos turnos primero`,
      );
    }
  }
}
