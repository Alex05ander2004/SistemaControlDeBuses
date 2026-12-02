import { ArgumentsHost, Catch, ConflictException, NotFoundException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '../generated/prisma/client';

/** Traduce los errores de la base que llegan por carreras entre peticiones; el resto sigue igual. */
export function toHttpError(error: { code: string }): Error | null {
  switch (error.code) {
    case 'P2002': // violación de unicidad
      return new ConflictException('Ya existe un registro con esos datos');
    case 'P2003': // clave foránea
      return new ConflictException(
        'El registro está en uso o hace referencia a algo que no existe',
      );
    case 'P2025': // el registro desapareció
      return new NotFoundException('El registro ya no existe');
    default:
      return null;
  }
}

@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter extends BaseExceptionFilter {
  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    super.catch(toHttpError(exception) ?? exception, host);
  }
}
