# ADR 0003 - Autenticación y autorización

**Estado:** aceptada

## Contexto

El legado no autenticaba la API; la protección de rutas existía solo en el cliente, y el login devolvía el hash.

## Decisión

- Token de acceso JWT de vida corta (15 min) en memoria del cliente.
- Refresh token opaco (48 bytes aleatorios) y rotativo, en cookie `httpOnly`, `Secure` (en producción), `SameSite=Lax`, `Path=/auth`; en la BD solo se guarda su hash SHA-256.
- Un refresh token canjeado se marca con `rotatedAt` (canje y emisión en una transacción). Reutilizarlo pasados 10 s se interpreta como robo y revoca todas las sesiones del usuario; dentro de esos 10 s (doble pestaña, doble efecto en desarrollo) solo se rechaza la petición. Un token cerrado a propósito (logout, cambio de contraseña, desactivación) no tiene `rotatedAt`: responde 401 sin afectar a las demás sesiones.
- La cookie solo se borra ante un 401 definitivo: un error del servidor al renovar no desconecta a nadie.
- Hash de contraseñas con argon2 (alternativa: bcrypt con coste >= 12).
- RBAC con guards de NestJS y decorador `@Roles()`; deny by default.
- `helmet`, rate limiting en login, CORS restringido al origen del web, validación de DTOs.
- El rol solo lo asigna un ADMIN; el registro público no existe.
- Guards globales en este orden: límite de peticiones (login: 5 por minuto), autenticación (todo exige token salvo `@Public()`) y roles (`@Roles()`).
- En cada petición autenticada el guard lee rol y estado desde la BD (el rol del token no se usa): degradar o desactivar a un usuario tiene efecto inmediato. Cuesta una consulta por clave primaria.
- Nadie puede cambiar su propio rol ni el estado de su cuenta, y los cambios de rol o estado se hacen bajo candado para que siempre quede al menos un administrador activo.

- Además del límite por IP, cada cuenta admite 10 intentos cada 15 minutos (en memoria).
- `NODE_ENV` es obligatorio; en producción la cookie es `Secure` y su ruta se ajusta con `AUTH_COOKIE_PATH` (ver [despliegue](../despliegue.md)).
- El token de acceso dura entre 1 minuto y 1 hora; los refresh tokens caducados se borran cada 6 horas.

## Consecuencias

- Nunca se serializa `password_hash` (DTOs de salida explícitos).
- El frontend solo oculta UI según rol; la seguridad real vive en la API.
