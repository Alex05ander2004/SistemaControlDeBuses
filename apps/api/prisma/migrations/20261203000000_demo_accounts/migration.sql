-- Marca las cuentas de la demostración pública (ver docs/despliegue.md).
ALTER TABLE "users" ADD COLUMN "is_demo" BOOLEAN NOT NULL DEFAULT false;
