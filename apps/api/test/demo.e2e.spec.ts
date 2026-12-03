import request from 'supertest';
import { DEMO_PASSWORD } from '../src/demo/demo.accounts';
import { DemoService } from '../src/demo/demo.service';
import { createTestContext, TestContext } from './helpers/test-app';

describe('demostración pública', () => {
  let ctx: TestContext;
  const http = () => request(ctx.app.getHttpServer());
  const signIn = async (username: string) => {
    const res = await http()
      .post('/auth/login')
      .send({ username, password: DEMO_PASSWORD })
      .expect(200);
    return { auth: { Authorization: `Bearer ${res.body.accessToken as string}` }, res };
  };

  beforeAll(async () => {
    process.env.DEMO_MODE = 'true';
    ctx = await createTestContext();
  }, 60_000);

  afterAll(async () => {
    await ctx.close();
    delete process.env.DEMO_MODE;
  });

  it('publica las tres cuentas y todas pueden entrar', async () => {
    const { body } = await http().get('/auth/demo').expect(200);
    expect(body.accounts.map((a: { role: string }) => a.role)).toEqual([
      'ADMIN',
      'DRIVER',
      'WORKER',
    ]);
    for (const account of body.accounts) {
      const { res } = await signIn(account.username);
      expect(res.body.user).toMatchObject({ role: account.role, isDemo: true });
    }
  });

  it('prepara viajes de hoy una sola vez', async () => {
    const count = () => ctx.prisma.shift.count();
    const before = await count();
    expect(before).toBe(16);
    await ctx.app.get(DemoService).ensureData();
    expect(await count()).toBe(before);

    const { auth } = await signIn('demo.admin');
    const { body } = await http().get('/dashboard').set(auth).expect(200);
    expect(body.shifts).toHaveLength(2);
    const totals = body.week.map(
      (day: { present: number; absent: number; pending: number }) =>
        day.present + day.absent + day.pending,
    );
    expect(totals).toEqual(Array(7).fill(16));
  });

  it('el administrador de prueba lee pero no puede cambiar nada', async () => {
    const { auth } = await signIn('demo.admin');
    const bus = await ctx.prisma.bus.findFirstOrThrow();
    const shift = await ctx.prisma.shift.findFirstOrThrow({ include: { passengers: true } });
    const worker = shift.passengers[0]!.workerId;

    await http().get('/buses').set(auth).expect(200);
    await http().post('/buses').set(auth).send({}).expect(403);
    await http().patch(`/buses/${bus.id}`).set(auth).send({ seats: 20 }).expect(403);
    await http().post('/users').set(auth).send({}).expect(403);
    await http().delete(`/shifts/${shift.id}/passengers/${worker}`).set(auth).expect(403);
    await http()
      .patch(`/shifts/${shift.id}/passengers/${worker}/attendance`)
      .set(auth)
      .send({ attendance: 'ABSENT' })
      .expect(403);
  });

  it('el conductor de prueba puede marcar asistencia', async () => {
    const { auth } = await signIn('demo.conductor');
    const mine = await http().get('/my/shifts').set(auth).expect(200);
    const today = await ctx.prisma.shiftPassenger.findFirstOrThrow({
      where: {
        attendance: 'PENDING',
        shiftId: { in: mine.body.items.map((s: { id: string }) => s.id) },
      },
      orderBy: { shift: { schedule: { date: 'asc' } } },
    });
    await http()
      .patch(`/shifts/${today.shiftId}/passengers/${today.workerId}/attendance`)
      .set(auth)
      .send({ attendance: 'PRESENT' })
      .expect(200);
  });

  it('no muestra cuentas reales a quien entra como prueba', async () => {
    const real = await ctx.createUser('ADMIN');
    const { auth } = await signIn('demo.admin');
    const list = await http().get('/users?pageSize=100').set(auth).expect(200);
    expect(list.body.items.every((u: { isDemo: boolean }) => u.isDemo)).toBe(true);
    await http().get(`/users/${real.id}`).set(auth).expect(404);
  });

  it('los intentos fallidos no dejan bloqueada una cuenta de prueba', async () => {
    for (let i = 0; i < 12; i += 1) {
      await http()
        .post('/auth/login')
        .send({ username: 'demo.worker-no', password: 'x' })
        .expect(i < 10 ? 401 : 429);
      await http()
        .post('/auth/login')
        .send({ username: 'demo.colaborador', password: 'x' })
        .expect(401);
    }
    await signIn('demo.colaborador');
  });
});
