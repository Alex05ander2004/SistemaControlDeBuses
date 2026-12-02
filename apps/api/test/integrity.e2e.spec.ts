import request from 'supertest';
import { addDays, todayIn } from '../src/common/dates';
import type { User } from '../src/generated/prisma/client';
import { createTestContext, TEST_PASSWORD, TestContext } from './helpers/test-app';

jest.setTimeout(120_000);

/** Reglas de integridad que se rompían con peticiones simultáneas, fechas pasadas o entradas raras. */
describe('Integridad (e2e)', () => {
  let ctx: TestContext;
  let http: ReturnType<TestContext['app']['getHttpServer']>;
  let admin: User;
  let adminToken: string;
  let counter = 0;

  const today = todayIn('America/Lima');
  const auth = (token = adminToken) => ({ Authorization: `Bearer ${token}` });
  const post = (path: string, body: object, token = adminToken) =>
    request(http).post(path).set(auth(token)).send(body);
  const patch = (path: string, body: object, token = adminToken) =>
    request(http).patch(path).set(auth(token)).send(body);

  /** Turno directo en la base, con recursos propios. */
  async function makeShift(
    options: {
      date?: string;
      departure?: string;
      arrival?: string;
      seats?: number;
      driver?: User;
      workers?: User[];
      active?: boolean;
    } = {},
  ) {
    counter += 1;
    const driver = options.driver ?? (await ctx.createUser('DRIVER'));
    const route = await ctx.prisma.route.create({
      data: { origin: `Salida ${counter}`, destination: `Llegada ${counter}` },
    });
    const bus = await ctx.prisma.bus.create({
      data: { plate: `INT-${counter}`, brand: 'Volvo', model: 'B270F', seats: options.seats ?? 40 },
    });
    const schedule = await ctx.scheduleFor(
      options.date ?? addDays(today, 10),
      options.departure ?? '08:00',
      options.arrival ?? '10:00',
    );
    const shift = await ctx.prisma.shift.create({
      data: {
        routeId: route.id,
        scheduleId: schedule.id,
        busId: bus.id,
        driverId: driver.id,
        active: options.active ?? true,
        passengers: { create: (options.workers ?? []).map((w) => ({ workerId: w.id })) },
      },
    });
    return { shift, route, bus, schedule, driver };
  }

  /**
   * El PostgreSQL embebido de las pruebas (PGlite) cierra la conexión tras una sentencia rechazada;
   * esta consulta la descarta para que el pool abra otra. Con PostgreSQL real no ocurre.
   */
  const dropBrokenConnection = () => ctx.prisma.$queryRaw`SELECT 1`.catch(() => undefined);

  const workers = async (count: number) => {
    const list: User[] = [];
    for (let i = 0; i < count; i += 1) list.push(await ctx.createUser('WORKER'));
    return list;
  };

  beforeAll(async () => {
    ctx = await createTestContext();
    http = ctx.app.getHttpServer();
    admin = await ctx.createUser('ADMIN');
    adminToken = await ctx.tokenFor(admin.username);
  });

  afterAll(async () => {
    await ctx.close();
  });

  describe('peticiones simultáneas', () => {
    it('asignar pasajeros y reducir asientos a la vez no sobrevende el bus', async () => {
      const { shift, bus } = await makeShift({ seats: 40 });
      const group = await workers(20);

      const [added, shrunk] = await Promise.all([
        post(`/shifts/${shift.id}/passengers`, { workerIds: group.map((w) => w.id) }),
        patch(`/buses/${bus.id}`, { seats: 12 }),
      ]);

      const seats = (await ctx.prisma.bus.findUniqueOrThrow({ where: { id: bus.id } })).seats;
      const riders = await ctx.prisma.shiftPassenger.count({ where: { shiftId: shift.id } });
      expect(riders).toBeLessThanOrEqual(seats);
      expect([added.status, shrunk.status].sort()).toContain(409);
    });

    it('crear un turno y mandar el bus a mantenimiento a la vez no dejan un turno con bus parado', async () => {
      const base = await makeShift({ active: false });
      const body = {
        routeId: base.route.id,
        scheduleId: base.schedule.id,
        busId: base.bus.id,
        driverId: base.driver.id,
      };

      await Promise.all([
        post('/shifts', body),
        patch(`/buses/${base.bus.id}`, { status: 'MAINTENANCE' }),
      ]);

      const bus = await ctx.prisma.bus.findUniqueOrThrow({ where: { id: base.bus.id } });
      const activeShifts = await ctx.prisma.shift.count({
        where: { busId: bus.id, active: true },
      });
      expect(bus.status !== 'ACTIVE' && activeShifts > 0).toBe(false);
    });

    it('marcar asistencia y quitar al pasajero a la vez: una de las dos falla, sin error 500', async () => {
      const [worker] = await workers(1);
      const { shift } = await makeShift({
        date: today,
        workers: [worker],
        departure: '01:00',
        arrival: '02:00',
      });

      const results = await Promise.all([
        patch(`/shifts/${shift.id}/passengers/${worker.id}/attendance`, { attendance: 'PRESENT' }),
        request(http).delete(`/shifts/${shift.id}/passengers/${worker.id}`).set(auth()),
      ]);

      const statuses = results.map((res) => res.status);
      expect(statuses.every((status) => status < 500)).toBe(true);
      expect(statuses.filter((status) => status < 300)).toHaveLength(1);
    });

    it.each([
      ['la misma placa', '/buses', { plate: 'DUP-001', brand: 'Volvo', model: 'B270F', seats: 20 }],
      ['la misma ruta', '/routes', { origin: 'Plaza Norte', destination: 'Planta Sur' }],
      [
        'el mismo horario',
        '/schedules',
        { date: '2031-01-15', departureTime: '06:00', arrivalTime: '07:00' },
      ],
    ])(
      'dos altas simultáneas de %s: una se crea y la otra recibe 409',
      async (_name, path, body) => {
        const results = await Promise.all([post(path, body), post(path, body)]);
        expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
        await dropBrokenConnection();
      },
    );

    it('la base rechaza duplicados aunque se salten las comprobaciones del servicio', async () => {
      await ctx.prisma.route.create({ data: { origin: 'Av. Central', destination: 'Muelle' } });
      await expect(
        ctx.prisma.route.create({ data: { origin: 'AV. CENTRAL', destination: 'muelle' } }),
      ).rejects.toMatchObject({ code: 'P2002' });
      await dropBrokenConnection();

      await ctx.prisma.bus.create({
        data: { plate: 'UNI-100', brand: 'a', model: 'b', seats: 20 },
      });
      await expect(
        ctx.prisma.bus.create({ data: { plate: 'uni-100', brand: 'a', model: 'b', seats: 20 } }),
      ).rejects.toMatchObject({ code: 'P2002' });
      await dropBrokenConnection();
    });
  });

  describe('turnos pasados', () => {
    it('no impiden retirar un bus, desactivar la ruta ni desactivar al conductor', async () => {
      const past = await makeShift({ date: addDays(today, -30) });

      await patch(`/buses/${past.bus.id}`, { status: 'RETIRED' }).expect(200);
      await patch(`/routes/${past.route.id}`, { active: false }).expect(200);
      await patch(`/users/${past.driver.id}`, { status: 'INACTIVE' }).expect(200);

      const kept = await ctx.prisma.shift.findUniqueOrThrow({ where: { id: past.shift.id } });
      expect(kept.active).toBe(true); // el historial se conserva
    });

    it('los de hoy sí bloquean', async () => {
      const current = await makeShift({ date: today, departure: '03:00', arrival: '04:00' });
      await patch(`/buses/${current.bus.id}`, { status: 'RETIRED' }).expect(409);
      await patch(`/routes/${current.route.id}`, { active: false }).expect(409);
      await patch(`/users/${current.driver.id}`, { status: 'INACTIVE' }).expect(409);
    });
  });

  describe('pasajeros y conductores', () => {
    it('un colaborador con viajes próximos no puede cambiar de rol ni desactivarse', async () => {
      const [worker] = await workers(1);
      const { shift } = await makeShift({ workers: [worker], date: addDays(today, 11) });

      const res = await patch(`/users/${worker.id}`, { role: 'DRIVER' }).expect(409);
      expect(res.body.message).toMatch(/1 turno próximo/);
      await patch(`/users/${worker.id}`, { status: 'INACTIVE' }).expect(409);

      await request(http)
        .delete(`/shifts/${shift.id}/passengers/${worker.id}`)
        .set(auth())
        .expect(204);
      await patch(`/users/${worker.id}`, { role: 'DRIVER' }).expect(200);
    });

    it('quien viaja como pasajero no puede conducir otro turno a la misma hora', async () => {
      const [rider] = await workers(1);
      const date = addDays(today, 12);
      await makeShift({ workers: [rider], date });
      // Cambio de rol forzado en la base (la API ya lo impide) para probar la segunda barrera.
      await ctx.prisma.user.update({ where: { id: rider.id }, data: { role: 'DRIVER' } });
      const other = await makeShift({ date, departure: '09:00', arrival: '11:00' });

      const res = await patch(`/shifts/${other.shift.id}`, { driverId: rider.id }).expect(409);
      expect(res.body.message).toMatch(/ya viaja como pasajero/);
    });

    it('no se reactiva un turno cuyos pasajeros ya no son colaboradores activos', async () => {
      const [worker] = await workers(1);
      const { shift } = await makeShift({
        workers: [worker],
        active: false,
        date: addDays(today, 13),
      });
      await patch(`/users/${worker.id}`, { status: 'INACTIVE' }).expect(200);

      const res = await patch(`/shifts/${shift.id}`, { active: true }).expect(409);
      expect(res.body.message).toMatch(/ya no son colaboradores activos/);
    });
  });

  describe('plazo para marcar asistencia', () => {
    async function shiftOn(daysAgo: number) {
      const [worker] = await workers(1);
      const made = await makeShift({ date: addDays(today, -daysAgo), workers: [worker] });
      const url = `/shifts/${made.shift.id}/passengers/${worker.id}/attendance`;
      return { url, token: await ctx.tokenFor(made.driver.username) };
    }

    it('el conductor marca hasta el día siguiente, no después', async () => {
      const yesterday = await shiftOn(1);
      await patch(yesterday.url, { attendance: 'PRESENT' }, yesterday.token).expect(200);

      const older = await shiftOn(2);
      const res = await patch(older.url, { attendance: 'PRESENT' }, older.token).expect(409);
      expect(res.body.message).toMatch(/plazo para marcar terminó/);
      await patch(older.url, { attendance: 'PRESENT' }).expect(200); // el admin sí puede
    });

    it('el conductor no puede cambiar lo que corrigió un administrador', async () => {
      const shift = await shiftOn(0);
      await patch(shift.url, { attendance: 'PRESENT' }, shift.token).expect(200);
      await patch(shift.url, { attendance: 'ABSENT' }).expect(200);

      const res = await patch(shift.url, { attendance: 'PRESENT' }, shift.token).expect(409);
      expect(res.body.message).toMatch(/administrador ya corrigió/);

      // Si el admin deshace su corrección, el conductor vuelve a poder marcar.
      await patch(shift.url, { attendance: 'PENDING' }).expect(200);
      await patch(shift.url, { attendance: 'PRESENT' }, shift.token).expect(200);
    });
  });

  describe('entradas inválidas responden 400, no 500', () => {
    it('null en un PATCH', async () => {
      const [worker] = await workers(1);
      const { bus, route, shift, schedule } = await makeShift({ date: addDays(today, 14) });
      const cases: [string, object][] = [
        [`/users/${worker.id}`, { fullName: null }],
        [`/users/${worker.id}`, { password: null }],
        [`/users/${worker.id}`, { role: null }],
        [`/users/${worker.id}`, { status: null }],
        [`/buses/${bus.id}`, { seats: null }],
        [`/buses/${bus.id}`, { status: null }],
        [`/routes/${route.id}`, { origin: null }],
        [`/routes/${route.id}`, { active: null }],
        [`/schedules/${schedule.id}`, { date: null }],
        [`/shifts/${shift.id}`, { busId: null }],
        [`/shifts/${shift.id}`, { active: null }],
      ];
      for (const [url, body] of cases) {
        const res = await patch(url, body);
        expect([url, body, res.status]).toEqual([url, body, 400]);
      }
    });

    it('permite seguir borrando el teléfono y la dirección con null', async () => {
      const [worker] = await workers(1);
      await patch(`/users/${worker.id}`, { phone: null, address: null }).expect(200);
    });

    it('una página desorbitada', async () => {
      await request(http).get('/users?page=1e20').set(auth()).expect(400);
      await request(http).get('/shifts?page=100001').set(auth()).expect(400);
    });

    it('el DNI se guarda en mayúsculas y no se duplica por mayúsculas', async () => {
      const base = {
        fullName: 'Persona Extranjera',
        password: TEST_PASSWORD,
        birthDate: '1990-01-01',
        sex: 'MALE',
        role: 'WORKER',
      };
      const first = await post('/users', {
        ...base,
        username: 'ext1',
        email: 'e1@x.test',
        dni: 'ce123456',
      }).expect(201);
      expect(first.body.dni).toBe('CE123456');
      await post('/users', {
        ...base,
        username: 'ext2',
        email: 'e2@x.test',
        dni: 'CE123456',
      }).expect(409);
    });
  });

  describe('sesiones', () => {
    const login = async (username: string, password = TEST_PASSWORD) => {
      const res = await request(http).post('/auth/login').send({ username, password }).expect(200);
      return (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    };
    const refresh = (cookie: string) => request(http).post('/auth/refresh').set('Cookie', cookie);
    const longAgo = (userId: string) =>
      ctx.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: { not: null } },
        data: { revokedAt: new Date(Date.now() - 60_000) },
      });

    it('tras restablecer la contraseña, un dispositivo viejo no cierra la sesión nueva', async () => {
      const user = await ctx.createUser('WORKER');
      const phone = await login(user.username);
      await patch(`/users/${user.id}`, { password: 'Clave-restablecida-999' }).expect(200);
      const laptop = await login(user.username, 'Clave-restablecida-999');
      await longAgo(user.id);

      await refresh(phone).expect(401);
      await refresh(laptop).expect(200);
    });

    it('un token cerrado con logout tampoco cierra las demás sesiones', async () => {
      const user = await ctx.createUser('WORKER');
      const first = await login(user.username);
      const second = await login(user.username);
      await request(http).post('/auth/logout').set('Cookie', first).expect(204);
      await longAgo(user.id);

      await refresh(first).expect(401);
      await refresh(second).expect(200);
    });
  });
});
