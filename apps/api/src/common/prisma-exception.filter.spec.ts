import { ConflictException, NotFoundException } from '@nestjs/common';
import { toHttpError } from './prisma-exception.filter';

describe('toHttpError', () => {
  it.each([
    ['P2002', ConflictException],
    ['P2003', ConflictException],
    ['P2025', NotFoundException],
  ])('traduce %s', (code, type) => {
    expect(toHttpError({ code })).toBeInstanceOf(type);
  });

  it('deja pasar los demás errores', () => {
    expect(toHttpError({ code: 'P1001' })).toBeNull();
  });
});
