import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import { addDays, dateOnly, todayIn } from '../common/dates';
import { LOCKS, withLocks, type Tx } from '../common/locks';
import type { Env } from '../config/env';
import type { Role } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from './demo.accounts';

/** Pasajeros de relleno: aparecen en las listas, pero nadie puede entrar con ellos. */
const PASSENGERS = [
  'Ana Torres',
  'Luis Quispe',
  'Rosa Mamani',
  'Jorge Rojas',
  'Carmen Flores',
  'Pedro Huamán',
  'Lucía Vargas',
];

const BUSES = [
  { plate: 'DEM-101', brand: 'Mercedes-Benz', model: 'OF 1721', seats: 40, status: 'ACTIVE' },
  { plate: 'DEM-202', brand: 'Volvo', model: 'B270F', seats: 45, status: 'ACTIVE' },
  { plate: 'DEM-303', brand: 'Scania', model: 'K250', seats: 44, status: 'MAINTENANCE' },
] as const;

const TRIPS = [
  { origin: 'Los Olivos', destination: 'Planta Central', departure: '06:30', arrival: '07:30' },
  { origin: 'Planta Central', destination: 'Los Olivos', departure: '18:00', arrival: '19:00' },
];

/** Días que se mantienen con viajes: la última semana, hoy y mañana. */
const FIRST_DAY = -6;
const LAST_DAY = 1;

const time = (value: string) => new Date(`1970-01-01T${value}:00.000Z`);

@Injectable()
export class DemoService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DemoService.name);
  private readyFor?: string;
  private pending?: Promise<void>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  get enabled(): boolean {
    return this.config.get('DEMO_MODE', { infer: true });
  }

  async onApplicationBootstrap() {
    await this.ensureData();
  }

  /**
   * Deja las cuentas y los viajes de prueba al día. Trabaja una vez por fecha y nunca lanza: un
   * fallo aquí no debe impedir que la API arranque ni que alguien inicie sesión.
   */
  async ensureData(): Promise<void> {
    if (!this.enabled) return;
    const today = todayIn(this.config.get('APP_TIMEZONE', { infer: true }));
    if (this.readyFor === today) return;
    this.pending ??= this.load(today)
      .then(() => {
        this.readyFor = today;
      })
      .catch((error: unknown) => {
        this.logger.error('No se pudieron preparar los datos de demostración', error);
      })
      .finally(() => {
        this.pending = undefined;
      });
    await this.pending;
  }

  private async load(today: string) {
    const publicHash = await argon2.hash(DEMO_PASSWORD);
    const lockedHash = await argon2.hash(randomBytes(32).toString('hex'));

    await withLocks(this.prisma, [LOCKS.SHIFTS, LOCKS.USERS], async (tx) => {
      const [, driver, worker] = await this.ensureUsers(tx, DEMO_ACCOUNTS, publicHash);
      const others = await this.ensureUsers(
        tx,
        [
          { role: 'DRIVER', username: 'demo.conductor2', fullName: 'Julio Ramos', dni: '99000004' },
          ...PASSENGERS.map((fullName, index) => ({
            role: 'WORKER' as const,
            username: `demo.pasajero${index + 1}`,
            fullName,
            dni: String(99000010 + index),
          })),
        ],
        lockedHash,
      );
      const [secondDriver, ...passengers] = others;
      if (!driver || !worker || !secondDriver) return;

      const buses = [];
      for (const bus of BUSES) {
        buses.push(
          await tx.bus.upsert({ where: { plate: bus.plate }, update: {}, create: { ...bus } }),
        );
      }
      const routes = [];
      for (const { origin, destination } of TRIPS) {
        routes.push(
          (await tx.route.findFirst({ where: { origin, destination } })) ??
            (await tx.route.create({ data: { origin, destination } })),
        );
      }
      const riders = [worker, ...passengers.filter((p) => p !== null)];

      for (let offset = FIRST_DAY; offset <= LAST_DAY; offset += 1) {
        const date = addDays(today, offset);
        for (const [index, trip] of TRIPS.entries()) {
          // Ida y vuelta usan buses y conductores distintos.
          const driverId = index === 0 ? driver.id : secondDriver.id;
          const slot = {
            date: dateOnly(date),
            departureTime: time(trip.departure),
            arrivalTime: time(trip.arrival),
          };
          const schedule = await tx.schedule.upsert({
            where: { date_departureTime_arrivalTime: slot },
            update: {},
            create: slot,
          });
          const key = { scheduleId: schedule.id, routeId: routes[index]!.id, driverId };
          if (await tx.shift.findFirst({ where: key, select: { id: true } })) continue;

          const past = offset < 0;
          const shift = await tx.shift.create({ data: { ...key, busId: buses[index]!.id } });
          await tx.shiftPassenger.createMany({
            data: riders.map((rider, seat) => ({
              shiftId: shift.id,
              workerId: rider.id,
              // Una falta de vez en cuando, para que los reportes tengan algo que mostrar.
              ...(past && {
                attendance:
                  (seat + index - offset) % 6 === 0 ? ('ABSENT' as const) : ('PRESENT' as const),
                markedAt: new Date(`${date}T${index === 0 ? '12:40' : '23:10'}:00.000Z`),
                markedById: driverId,
              }),
            })),
          });
        }
      }

      // Los días que quedaron sin marcar y ya no se pueden marcar se completan.
      await tx.shiftPassenger.updateMany({
        where: {
          attendance: 'PENDING',
          worker: { isDemo: true },
          shift: { schedule: { date: { lt: dateOnly(addDays(today, -1)) } } },
        },
        data: { attendance: 'PRESENT', markedAt: new Date() },
      });
    });
  }

  /**
   * Crea o restaura usuarios de prueba. Si el nombre, correo o DNI ya son de una cuenta real, no se
   * toca y se devuelve null.
   */
  private async ensureUsers(
    tx: Tx,
    users: { role: Role; username: string; fullName: string; dni: string }[],
    passwordHash: string,
  ) {
    const result = [];
    for (const user of users) {
      const email = `${user.username}@airova.example`;
      const clash = await tx.user.findFirst({
        where: { OR: [{ username: user.username }, { email }, { dni: user.dni }] },
      });
      if (clash && (!clash.isDemo || clash.username !== user.username)) {
        this.logger.warn(`"${user.username}" choca con una cuenta existente: no se crea`);
        result.push(null);
        continue;
      }
      const data = { ...user, email, passwordHash, status: 'ACTIVE' as const, isDemo: true };
      result.push(
        clash
          ? await tx.user.update({ where: { id: clash.id }, data })
          : await tx.user.create({
              data: { ...data, birthDate: new Date('1990-01-01'), sex: 'MALE' },
            }),
      );
    }
    return result;
  }
}
