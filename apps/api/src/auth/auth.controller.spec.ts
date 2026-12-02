import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import type { Env } from '../config/env';
import { AuthController, REFRESH_COOKIE } from './auth.controller';
import { AuthService, RefreshRaceException } from './auth.service';

async function refreshFailingWith(error: Error) {
  const auth = { refresh: jest.fn().mockRejectedValue(error) } as unknown as AuthService;
  const config = { get: () => 'test' } as unknown as ConfigService<Env, true>;
  const res = { clearCookie: jest.fn(), cookie: jest.fn() };
  const req = { cookies: { [REFRESH_COOKIE]: 'token' } } as unknown as Request;

  const controller = new AuthController(auth, config);
  await expect(controller.refresh(req, res as unknown as Response)).rejects.toBe(error);
  return res.clearCookie;
}

describe('AuthController.refresh y la cookie', () => {
  it('la borra cuando la sesión ya no vale', async () => {
    expect(await refreshFailingWith(new UnauthorizedException())).toHaveBeenCalled();
  });

  it('la conserva si falla otra cosa, como la base de datos', async () => {
    expect(await refreshFailingWith(new Error('conexión perdida'))).not.toHaveBeenCalled();
  });

  it('la conserva en una carrera entre dos renovaciones', async () => {
    expect(await refreshFailingWith(new RefreshRaceException())).not.toHaveBeenCalled();
  });
});
