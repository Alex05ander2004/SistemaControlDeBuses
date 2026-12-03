import request from 'supertest';
import { addDays, todayIn } from '../src/common/dates';
import type { Attendance } from '../src/generated/prisma/client';
import { createTestContext, TestContext } from './helpers/test-app';

jest.setTimeout(120_000);

describe('Dashboard (e2e)', () => {
  let ctx: TestContext;
  let adminToken: string;
  let driverToken: string;
  const today = todayIn('America/Lima');
  let counter = 0;

  const get = (token: string) =>
    request(ctx.app.getHttpServer()).get('/dashboard').set('Authorization', `Bearer ${token}`);

  async function makeShift(date: string, marks: Attendance[], active = true) {
    counter += 1;
    const driver = await ctx.createUser('DRIVER');
    const workers: { id: string }[] = [];
    for (let i = 0; i < marks.length; i += 1) workers.push(await ctx.createUser('WORKER'));
    const route = await ctx.prisma.route.create({
      data: { origin: `Origen ${counter}`, destination: 'Planta' },
    });
    const bus = await ctx.prisma.bus.create({
      data: { plate: `DSH-${counter}`, brand: 'Volvo', model: 'B270F', seats: 20 },
    });
    const schedule = await ctx.scheduleFor(date, '08:00', '09:00');
    await ctx.prisma.shift.create({
      data: {
        routeId: route.id,
        scheduleId: schedule.id,
        busId: bus.id,
        driverId: driver.id,
        active,
        passengers: {
          create: marks.map((attendance, i) => ({ workerId: workers[i].id, attendance })),
        },
      },
    });
  }

  beforeAll(async () => {
    ctx = await createTestContext();
    const admin = await ctx.createUser('ADMIN');
    const driver = await ctx.createUser('DRIVER');
    adminToken = await ctx.tokenFor(admin.username);
    driverToken = await ctx.tokenFor(driver.username);

    await makeShift(today, ['PRESENT', 'PENDING']);
    await makeShift(addDays(today, -6), ['ABSENT', 'PRESENT', 'PRESENT']);
    await makeShift(addDays(today, -7), ['PRESENT']); // fuera de la semana
    await makeShift(addDays(today, 1), ['PENDING']); // futuro
    await makeShift(addDays(today, -1), ['PRESENT'], false); // inactivo: no cuenta
    await ctx.prisma.bus.create({
      data: { plate: 'MNT-001', brand: 'a', model: 'b', seats: 20, status: 'MAINTENANCE' },
    });
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('resume la flota, los turnos de hoy y la semana', async () => {
    const res = await get(adminToken).expect(200);

    expect(res.body.date).toBe(today);
    expect(res.body.buses).toEqual({ active: 5, maintenance: 1, retired: 0 });
    expect(res.body.shifts).toHaveLength(1);
    expect(res.body.shifts[0].summary).toEqual({ present: 1, absent: 0, pending: 1 });

    expect(res.body.week).toHaveLength(7);
    expect(res.body.week[0]).toEqual({
      date: addDays(today, -6),
      present: 2,
      absent: 1,
      pending: 0,
    });
    expect(res.body.week[5]).toMatchObject({ present: 0, absent: 0, pending: 0 });
    expect(res.body.week[6]).toEqual({ date: today, present: 1, absent: 0, pending: 1 });
  });

  it('es solo para administradores', async () => {
    await get(driverToken).expect(403);
    await request(ctx.app.getHttpServer()).get('/dashboard').expect(401);
  });
});
