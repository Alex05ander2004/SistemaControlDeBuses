import { ValidateIf } from 'class-validator';

/**
 * El campo puede omitirse, pero no llegar como `null`. `@IsOptional()` aceptaría `null` y la base
 * respondería con un error 500.
 */
export const IsOmittable = () => ValidateIf((_object, value) => value !== undefined);
