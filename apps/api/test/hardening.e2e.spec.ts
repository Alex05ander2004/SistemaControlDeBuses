import request from 'supertest';
import { MAX_LOGIN_ATTEMPTS } from '../src/auth/login-attempts';
import { TokenCleanup } from '../src/auth/token-cleanup';
import type { User } from '../src/generated/prisma/client';
import { createTestContext, TEST_PASSWORD, TestContext } from './helpers/test-app';

jest.setTimeout(120_000);

describe('Endurecimiento (e2e)', () => {
  let ctx: TestContext;
  let http: ReturnType<TestContext['app']['getHttpServer']>;
  let admin: User;
  let adminToken: string;

  const auth = () => ({ Authorization: `Bearer ${adminToken}` });
  const login = (username: string, password: string) =>
    request(http).post('/auth/login').send({ username, password });
  const actions = async (userId: string | null) =>
    (await ctx.prisma.auditLog.findMany({ where: { userId } })).map((log) => log.action);

  beforeAll(async () => {
    ctx = await createTestContext();
    http = ctx.app.getHttpServer();
    admin = await ctx.createUser('ADMIN');
    adminToken = await ctx.tokenFor(admin.username);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('bloquea una cuenta tras demasiados intentos, aunque luego se acierte', async () => {
    const user = await ctx.createUser('WORKER');
    for (let i = 0; i < MAX_LOGIN_ATTEMPTS; i += 1) {
      // Alternar usuario y correo no da intentos extra.
      await login(i % 2 ? user.email : user.username, 'no-es-la-clave').expect(401);
    }
    const res = await login(user.username, TEST_PASSWORD).expect(429);
    expect(res.body.message).toMatch(/Demasiados intentos/);
    await login(user.username, TEST_PASSWORD).expect(429);

    const logged = await actions(user.id);
    expect(logged.filter((a) => a === 'LOGIN_FAILED')).toHaveLength(MAX_LOGIN_ATTEMPTS);
    expect(logged.filter((a) => a === 'LOGIN_BLOCKED')).toHaveLength(1);

    // Las demás cuentas no se ven afectadas.
    await login(admin.username, TEST_PASSWORD).expect(200);
  });

  it('audita los accesos sin guardar lo escrito como usuario', async () => {
    const user = await ctx.createUser('WORKER');
    await login(user.username, TEST_PASSWORD).expect(200);
    await login('mi-clave-escrita-por-error', 'x').expect(401);

    expect(await actions(user.id)).toEqual(['LOGIN_SUCCEEDED']);
    const anonymous = await ctx.prisma.auditLog.findMany({ where: { userId: null } });
    expect(anonymous.map((log) => log.action)).toContain('LOGIN_FAILED');
    expect(JSON.stringify(anonymous)).not.toContain('mi-clave-escrita-por-error');
  });

  it('rechaza contraseñas comunes al crear y al restablecer', async () => {
    const body = {
      fullName: 'Persona Nueva',
      username: 'nueva',
      email: 'nueva@x.test',
      dni: '44556677',
      birthDate: '1990-01-01',
      sex: 'FEMALE',
      role: 'WORKER',
    };
    const create = (password: string) =>
      request(http)
        .post('/users')
        .set(auth())
        .send({ ...body, password });

    await create('Password123!').expect(400);
    await create('xx-nueva-2026').expect(400);
    const created = await create(TEST_PASSWORD).expect(201);
    const res = await request(http)
      .patch(`/users/${created.body.id}`)
      .set(auth())
      .send({ password: '1234567890' })
      .expect(400);
    expect(res.body.message).toMatch(/demasiado común/);
  });

  it('deja constancia de cada exportación CSV', async () => {
    await request(http)
      .get('/reports/attendance.csv?from=2026-01-01&to=2026-01-31')
      .set(auth())
      .expect(200);

    const log = await ctx.prisma.auditLog.findFirstOrThrow({
      where: { action: 'REPORT_EXPORTED' },
    });
    expect(log.userId).toBe(admin.id);
    expect(log.changes).toEqual({ from: '2026-01-01', to: '2026-01-31', rows: 0 });
  });

  it('limpia los refresh tokens caducados y conserva los vigentes', async () => {
    const user = await ctx.createUser('WORKER');
    const token = (tokenHash: string, offset: number) => ({
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + offset),
    });
    await ctx.prisma.refreshToken.createMany({
      data: [token('caducado', -1000), token('vigente', 60_000)],
    });

    await ctx.app.get(TokenCleanup).run();

    const left = await ctx.prisma.refreshToken.findMany({ where: { userId: user.id } });
    expect(left.map((t) => t.tokenHash)).toEqual(['vigente']);
  });
});
