# @airova/api

API REST de AIROVA: NestJS 11 + Prisma 7 + PostgreSQL 16.

## Endpoints actuales

| Método | Ruta                                          | Acceso         | Descripción                                                                                                                                                         |
| ------ | --------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/health`                                     | público        | Estado de la API y de la base de datos                                                                                                                              |
| POST   | `/auth/login`                                 | público        | Usuario/correo + contraseña. Límite: 5 por minuto e IP y 10 cada 15 min por cuenta                                                                                  |
| POST   | `/auth/refresh`                               | cookie         | Rota el refresh token y emite un access token nuevo                                                                                                                 |
| POST   | `/auth/logout`                                | cookie         | Revoca el refresh token                                                                                                                                             |
| GET    | `/auth/me`                                    | autenticado    | Usuario de la sesión                                                                                                                                                |
| GET    | `/users`                                      | ADMIN          | Lista paginada. Filtros: `search`, `role`, `status`, `page`, `pageSize`                                                                                             |
| GET    | `/users/:id`                                  | ADMIN          | Ficha completa de un usuario                                                                                                                                        |
| POST   | `/users`                                      | ADMIN          | Crea un usuario (la contraseña se guarda con argon2id)                                                                                                              |
| PATCH  | `/users/:id`                                  | ADMIN          | Edita datos, rol, estado o restablece la contraseña                                                                                                                 |
| GET    | `/buses`                                      | ADMIN          | Lista paginada. Filtros: `search` (placa, marca, modelo), `status`, `page`, `pageSize`                                                                              |
| GET    | `/buses/:id`                                  | ADMIN          | Ficha de un bus                                                                                                                                                     |
| POST   | `/buses`                                      | ADMIN          | Crea un bus (placa en mayúsculas, única)                                                                                                                            |
| PATCH  | `/buses/:id`                                  | ADMIN          | Edita datos o estado (`ACTIVE`, `MAINTENANCE`, `RETIRED` = baja)                                                                                                    |
| GET    | `/routes`                                     | ADMIN          | Lista paginada. Filtros: `search` (origen o destino), `active` (true/false), `page`, `pageSize`                                                                     |
| GET    | `/routes/:id`                                 | ADMIN          | Ficha de una ruta                                                                                                                                                   |
| POST   | `/routes`                                     | ADMIN          | Crea una ruta (activa por defecto)                                                                                                                                  |
| PATCH  | `/routes/:id`                                 | ADMIN          | Edita origen, destino o estado (se desactiva con `active: false`)                                                                                                   |
| GET    | `/schedules`                                  | ADMIN          | Lista paginada, fecha desc. Filtros: `from`, `to` (AAAA-MM-DD), `page`, `pageSize`                                                                                  |
| GET    | `/schedules/:id`                              | ADMIN          | Un horario                                                                                                                                                          |
| POST   | `/schedules`                                  | ADMIN          | Crea un horario (`date`, `departureTime`, `arrivalTime`)                                                                                                            |
| PATCH  | `/schedules/:id`                              | ADMIN          | Edita campos sueltos; valida contra el valor actual del otro                                                                                                        |
| DELETE | `/schedules/:id`                              | ADMIN          | Elimina (204); 409 si algún turno lo usa                                                                                                                            |
| GET    | `/shifts`                                     | ADMIN          | Lista paginada (fecha desc). Filtros: `from`, `to`, `active`, `routeId`, `busId`, `driverId`, `page`, `pageSize`                                                    |
| GET    | `/shifts/:id`                                 | ADMIN          | Detalle con el manifiesto de pasajeros                                                                                                                              |
| POST   | `/shifts`                                     | ADMIN          | Crea un turno (ruta + horario + bus + conductor)                                                                                                                    |
| PATCH  | `/shifts/:id`                                 | ADMIN          | Cambia recursos o estado (`active`); revalida choques y capacidad                                                                                                   |
| POST   | `/shifts/:id/passengers`                      | ADMIN          | Asigna colaboradores (`workerIds`, hasta 100) sin superar los asientos                                                                                              |
| DELETE | `/shifts/:id/passengers/:workerId`            | ADMIN          | Quita un pasajero (204) si aún no tiene asistencia registrada                                                                                                       |
| GET    | `/my/shifts`                                  | DRIVER, WORKER | Mis turnos activos desde hoy (el conductor, desde ayer). Filtros: `from`, `to`, `page`, `pageSize`. El conductor ve el avance; el colaborador, su propia asistencia |
| GET    | `/my/shifts/:id`                              | DRIVER, WORKER | Detalle de un turno propio (conductor: manifiesto; colaborador: solo lo suyo). 404 si no es suyo                                                                    |
| PATCH  | `/shifts/:id/passengers/:workerId/attendance` | ADMIN, DRIVER  | Marca `PRESENT`, `ABSENT` o deshace con `PENDING`                                                                                                                   |
| GET    | `/attendance/overview`                        | ADMIN          | Resumen de asistencia de los turnos activos de un día (`date`, hoy por defecto)                                                                                     |
| GET    | `/dashboard`                                  | ADMIN          | Resumen de hoy: buses por estado, turnos del día y asistencia de los últimos 7 días (solo turnos activos)                                                           |
| GET    | `/reports`                                    | ADMIN          | Informes por turno, más recientes primero. Filtros: `from`, `to` (fecha del turno), `shiftId`, `search`, `page`, `pageSize`                                         |
| GET    | `/reports/:id`                                | ADMIN          | Un informe                                                                                                                                                          |
| POST   | `/reports`                                    | ADMIN          | Crea un informe (`shiftId`, `notes` de 3 a 2000 caracteres)                                                                                                         |
| PATCH  | `/reports/:id`                                | ADMIN          | Edita solo el texto (`notes`)                                                                                                                                       |
| DELETE | `/reports/:id`                                | ADMIN          | Elimina un informe (204)                                                                                                                                            |
| GET    | `/reports/attendance`                         | ADMIN          | Reporte de asistencia por rango: resumen + filas paginadas. Filtros: `from`, `to`, `shiftId`, `attendance`, `page`, `pageSize`                                      |
| GET    | `/reports/attendance.csv`                     | ADMIN          | Exporta ese reporte como CSV (mismos filtros, sin paginar)                                                                                                          |

`GET /health/live` (el proceso responde) y `GET /health` (además, la base) son públicos. Ninguna respuesta se guarda en caché (`Cache-Control: no-store`).

Todo lo no marcado `@Public()` exige `Authorization: Bearer <accessToken>`. `@Roles()` restringe por rol. Ver ADR 0003.

## Comandos

```sh
npm run start:dev --workspace @airova/api   # desarrollo (regenera el cliente Prisma)
npm run db:migrate --workspace @airova/api  # crea una migración nueva tras cambiar schema.prisma
npm run db:deploy --workspace @airova/api   # aplica migraciones existentes
npm run db:seed --workspace @airova/api     # administrador inicial (y datos de ejemplo opcionales)
npm test --workspace @airova/api
```

## Entradas y errores

- Omitir un campo en un PATCH lo deja igual; enviar `null` es 400, salvo en los campos que se pueden vaciar (teléfono, dirección).
- Los errores de la base que aparecen por carreras se traducen a 409 (duplicado o referencia en uso) o 404 (registro desaparecido).
- `page` admite como máximo 100 000.

## Notas

- El cliente de Prisma se genera en `src/generated/` (ignorado por git); `build`, `start:dev` y `test` lo regeneran.
- `prisma.config.ts` carga el `.env` de la raíz del monorepo.
- La migración inicial se generó con `prisma migrate diff`; cada cambio de esquema debe añadir una migración nueva, nunca editar una ya aplicada.

## Reglas de Usuarios

- No hay borrado: se desactiva con `status: INACTIVE`, lo que cierra sus sesiones y bloquea el acceso.
- Edad entre 18 y 60 años (regla heredada del sistema anterior). Usuario y correo se guardan en minúsculas y el DNI en mayúsculas; los tres son únicos (409 si se repiten).
- Un conductor con turnos desde hoy, o un colaborador con viajes pendientes desde hoy, no puede cambiar de rol ni desactivarse (409).
- Nadie puede cambiar su propio rol ni el estado de su cuenta, y siempre debe quedar al menos un administrador activo (comprobado bajo candado, también con peticiones simultáneas).
- Rol y estado se leen de la base en cada petición: degradar o desactivar tiene efecto inmediato, sin esperar a que caduque el token.
- Contraseñas de al menos 10 caracteres; se rechazan las comunes y las que contienen el usuario (solo al crearlas o cambiarlas).
- Se auditan los accesos: `LOGIN_SUCCEEDED`, `LOGIN_FAILED`, `LOGIN_BLOCKED` y `REFRESH_REUSE_DETECTED`. Nunca se guarda lo escrito como usuario o contraseña. El bloqueo por cuenta puede usarlo un tercero para impedir el acceso 15 minutos: se acepta a cambio de frenar la fuerza bruta.
- Cambiar la contraseña o desactivar a un usuario revoca sus refresh tokens.
- Crear y editar deja un registro en `audit_logs` (solo nombres de campos, nunca contraseñas).
- Pendiente: foto de perfil (`photoUrl` existe en el modelo, falta el almacenamiento de archivos).

## Reglas de Buses, Rutas y Horarios

- **Buses:** la placa se guarda en mayúsculas (`[A-Z0-9-]`, 5 a 10) y es única sin distinguir mayúsculas; asientos entre 10 y 80. No hay borrado: `RETIRED` es la baja.
- **Rutas:** origen y destino distintos (sin distinguir mayúsculas), con espacios normalizados; la pareja es única y el sentido contrario cuenta como otra ruta. Se desactivan con `active: false`.
- **Horarios:** la llegada debe ser posterior a la salida el mismo día (los viajes que cruzan la medianoche quedan fuera de alcance por ahora). La combinación fecha + salida + llegada es única. Se pueden borrar salvo que un turno los use.
- Todo queda en `audit_logs` (`BUS_*`, `ROUTE_*`, `SCHEDULE_*`).

## Reglas de Turnos

- **Recursos válidos:** la ruta y el bus deben estar activos y el conductor debe tener rol `DRIVER` y estar activo. Al editar solo se exige lo que cambia; al reactivar un turno se revisa todo, incluidos los pasajeros.
- **Sin choques:** un bus, un conductor o un colaborador no pueden estar en dos turnos **activos** del mismo día cuyos horarios se solapan (llegar justo cuando otro sale no choca). Un turno inactivo no bloquea nada. Quien viaja como pasajero tampoco puede conducir otro turno a la misma hora.
- **Capacidad:** los pasajeros no pueden superar los asientos del bus; la asignación es todo o nada. Solo se asignan colaboradores (`WORKER`) activos.
- **Concurrencia:** las escrituras de turnos, pasajeros y asistencia, y las de buses, rutas, horarios y usuarios que dependen de ellos, comprueban y escriben en una transacción con un candado compartido (`pg_advisory_xact_lock`, ver `src/common/locks.ts`): peticiones simultáneas no pueden sobrevender un bus, crear un choque ni dejar un turno con recursos inactivos.
- **Quitar pasajeros:** no se puede quitar a quien ya tiene la asistencia marcada.
- **Reglas hacia los otros módulos:** solo cuentan los turnos activos **de hoy en adelante** (los pasados son historial y no bloquean). Con turnos así, un bus no pasa a mantenimiento ni baja, ni queda con menos asientos que sus pasajeros; una ruta no se desactiva; un conductor no se desactiva ni cambia de rol. Un horario usado por cualquier turno no cambia de fecha ni de horas.
- Todo queda en `audit_logs` (`SHIFT_*`).

## Reglas de Asistencia

- **Quién marca:** el conductor, solo en sus turnos (en los ajenos recibe 404, sin revelar que existen), y el administrador, que puede corregir en cualquier turno activo. El colaborador no marca: solo consulta lo suyo.
- **Cuándo:** el conductor marca el día del turno y el siguiente (`DRIVER_GRACE_DAYS`); antes o después recibe 409 y la corrección la hace un administrador. El conductor no puede cambiar una marca puesta por un administrador (si este la deshace, vuelve a poder marcar). "Hoy" se calcula con la zona horaria `APP_TIMEZONE` (por defecto `America/Lima`), porque las fechas de los horarios no llevan zona. En un turno inactivo no se registra asistencia.
- **Deshacer:** `PENDING` limpia la marca y quién la hizo. Cada marca guarda `markedAt` y `markedBy` y queda en `audit_logs` (`ATTENDANCE_MARKED`).
- **Privacidad:** el colaborador nunca recibe la lista de los demás pasajeros ni sus datos; el conductor recibe solo los últimos 3 dígitos del DNI.
- Una vez marcada la asistencia, el pasajero ya no se puede quitar del turno.

## Reglas de Reportes

- **Informes por turno:** los crea el administrador; el autor queda registrado. Se permiten varios por turno (también en turnos pasados o inactivos, por ejemplo para documentar una cancelación), pero no en turnos **futuros** (409). Solo se edita el texto: el turno y el autor no cambian. Al borrar un turno se borran sus informes.
- **Reporte de asistencia:** cuenta solo turnos **activos** dentro del rango. Sin fechas usa los últimos 30 días hasta hoy (según `APP_TIMEZONE`) y devuelve en `from` y `to` las fechas usadas; el rango máximo es de 366 días. El `summary` cubre todo el rango sin el filtro `attendance`, de modo que las tarjetas no cambian al filtrar la tabla. La **tasa de asistencia** es `asistió / (asistió + faltó)` con un decimal, o `null` si todavía no hay marcas.
- **CSV:** UTF-8 con BOM (Excel respeta las tildes), separador coma y saltos CRLF. Las columnas son Fecha, Salida, Llegada, Ruta, Bus, Conductor, Colaborador, DNI, Asistencia, Marcado (hora en la zona de la app) y Marcado por. Las celdas que empiezan con `=`, `+`, `-` o `@` se prefijan con `'` para que un nombre malicioso no se ejecute como fórmula en Excel. Máximo 50 000 filas por exportación. Viaja con `Cache-Control: no-store` por contener datos personales.
- **Descarga desde el navegador:** requiere el token, así que la web la hace con `fetch` y un Blob. La API expone `Content-Disposition` por CORS para que el navegador pueda leer el nombre del archivo.
- Todo queda en `audit_logs` (`REPORT_*`), incluida cada exportación CSV (`REPORT_EXPORTED`, con rango y número de filas).

## Deuda conocida

- Dentro de transacciones, Prisma carga las relaciones (`include`) en paralelo sobre una sola conexión y `pg` avisa de que dejará de permitirlo en su versión 9: actualizar `pg` solo cuando Prisma lo resuelva.
- La auditoría se escribe después de la transacción: si fallara, el cambio quedaría hecho sin registro.
- El límite de intentos por cuenta vive en memoria (una sola instancia).
- Los índices únicos sin distinguir mayúsculas (rutas, placas, DNI) viven solo en SQL (Prisma no representa índices sobre expresiones): no borrarlos al generar migraciones nuevas.
- Los selectores de la web recorren todas las páginas (tope de 5000); con muchos datos habrá que usar un selector con búsqueda en el servidor.
- Los tests usan una base embebida de una sola conexión (PGlite), que además cierra la conexión tras una sentencia rechazada: la concurrencia real se comprobó aparte contra PostgreSQL y no forma parte de CI.
- No hay asignación de asiento concreto por pasajero (solo conteo contra la capacidad).
- La exportación es solo CSV; no hay PDF ni Excel nativo.
- El formulario de informes calcula "hasta hoy" con la fecha del navegador, mientras la API usa `APP_TIMEZONE`; si difieren puede haber un desfase de un día en los turnos de hoy.

## Tests

`DATABASE_POOL_MAX` (opcional) fija el tamaño del pool de conexiones; los tests lo ponen en 1 porque PGlite solo admite una conexión.

## Demostración pública

Con `DEMO_MODE=true`, `GET /auth/demo` (sin sesión) devuelve las cuentas de prueba. Esas cuentas (`users.is_demo`) reciben 403 en todo lo que no sea lectura, salvo el marcado de asistencia del conductor (`@AllowDemo`). Ver [Despliegue](../../docs/despliegue.md).
