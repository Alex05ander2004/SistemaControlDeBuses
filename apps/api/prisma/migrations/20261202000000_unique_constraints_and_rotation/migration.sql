-- Distingue un refresh token canjeado (rotado) de uno cerrado a propósito.
ALTER TABLE "refresh_tokens" ADD COLUMN "rotated_at" TIMESTAMP(3);

-- La unicidad también se garantiza en la base: dos peticiones simultáneas no pueden duplicar.
CREATE UNIQUE INDEX "schedules_date_departure_time_arrival_time_key"
  ON "schedules" ("date", "departure_time", "arrival_time");

-- Índices sobre expresiones (sin distinguir mayúsculas): Prisma no los representa en el esquema.
CREATE UNIQUE INDEX "routes_origin_destination_lower_key" ON "routes" (lower("origin"), lower("destination"));
CREATE UNIQUE INDEX "buses_plate_upper_key" ON "buses" (upper("plate"));
CREATE UNIQUE INDEX "users_dni_upper_key" ON "users" (upper("dni"));
