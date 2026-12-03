# Despliegue

El despliegue elegido es gratuito: **web y API en Render, base de datos en Neon**, descrito en [`render.yaml`](../render.yaml). Las secciones del final recogen lo que la aplicación necesita en cualquier otro proveedor.

## Qué esperar del plan gratuito

- La API se duerme tras 15 minutos sin visitas y la primera petición tarda cerca de un minuto.
- La base de Neon se suspende a los 5 minutos sin uso; ofrece 1 GB y 100 horas de cómputo al mes. Si se agotan, queda suspendida hasta el mes siguiente.
- Neon gratuito permite volver atrás solo unas horas: no sustituye a una copia de seguridad.

Cifras consultadas el 2026-12-02; confirmarlas en [Render](https://render.com/docs/free) y [Neon](https://neon.com/docs/introduction/plans).

## Paso a paso

### 1. Subir el código

Hacer `git push` a `main` y esperar a que el CI de GitHub termine en verde: Render solo publica si pasa.

### 2. Base de datos (Neon)

1. Crear una cuenta y un proyecto con PostgreSQL 16 en **AWS US East (N. Virginia)**.
2. En _Connect_, desactivar _Connection pooling_ y copiar la cadena (el servidor **no** debe terminar en `-pooler`). Es un secreto: no pegarla en el repositorio ni en un chat.

### 3. API y web (Render)

1. Crear una cuenta y elegir _New → Blueprint_ con este repositorio.
2. Cuando pida `DATABASE_URL`, pegar la cadena de Neon. `JWT_ACCESS_SECRET` se genera solo.
3. Aplicar y esperar. El build de la API crea las tablas.
4. Confirmar que las direcciones son `https://airova-buses-web.onrender.com` y `https://airova-buses-api.onrender.com`. Si Render les añadió un sufijo porque el nombre ya existía, cambiarlas en `render.yaml` (`WEB_ORIGIN`, `VITE_API_URL` y el `destination` del reenvío), volver a subir y comprobar en el panel que las variables quedaron actualizadas.

### 4. Crear el administrador (una sola vez)

Cuando Render haya terminado de construir la API (las tablas ya existen), desde el equipo de desarrollo y en la raíz del repositorio:

```powershell
node scripts/seed-production.mjs
```

Pregunta la cadena de Neon y la contraseña nueva del administrador. **No escribirlas en el comando:** se pegan cuando las pide y no se muestran. La contraseña necesita 12 caracteres o más y no puede contener «admin» ni «airova». El nombre de usuario sale de `SEED_ADMIN_USERNAME` del `.env` local (o `admin`).

### 5. Comprobar

```powershell
node scripts/verify-deploy.mjs https://airova-buses-web.onrender.com
```

Después, a mano: iniciar sesión, **recargar la página** y confirmar que la sesión sigue abierta. Si se cierra, el reenvío de Render no está pasando la cookie; la alternativa es un dominio propio con `app.` y `api.` (ver abajo).

### 6. Ajustar la IP del cliente (opcional)

La API limita las peticiones por IP (100 por minuto; el inicio de sesión, 5). Con `TRUST_PROXY_HOPS=1` es posible que todos los usuarios aparezcan con la IP de un proxy de Render y compartan ese límite. Para comprobarlo:

1. En el panel de la API, añadir `TRUST_PROXY_DEBUG=true`.
2. Intentar iniciar sesión y buscar en el registro la línea `[Proxy] ip=… x-forwarded-for=…`.
3. Si `ip` no es la IP pública propia, contar en `x-forwarded-for` desde la derecha hasta encontrarla: esa posición es el valor de `TRUST_PROXY_HOPS` (máximo 5).
4. **Quitar `TRUST_PROXY_DEBUG`**, porque escribe direcciones IP en el registro.

La API también es accesible directamente en su propia dirección, con menos proxys delante: al subir el valor, quien la llame así podría falsear su IP y saltarse este límite. El bloqueo por cuenta tras varios intentos fallidos sigue funcionando. Ante la duda, dejar `1`.

## Demostración pública

`DEMO_MODE=true` (ya incluido en `render.yaml`) hace que la API:

- Cree las cuentas `demo.admin`, `demo.conductor` y `demo.colaborador`, y muestre sus credenciales en el login.
- Prepare viajes de ejemplo (buses `DEM-…`) de la última semana, hoy y mañana. Se renuevan al arrancar y al entrar con una cuenta de prueba.
- Las limite a consultar. El conductor de prueba puede además marcar asistencia.
- Les oculte la lista de usuarios reales. **El resto de datos sí lo ven** (buses, rutas, turnos, pasajeros y reportes): no cargues información de personas reales en un sitio con la demostración activada.

Para apagarla, pon `DEMO_MODE=false`: las cuentas de prueba dejan de funcionar al instante. Los datos de ejemplo permanecen en la base.

## Copias de seguridad

Hace falta tener instaladas las herramientas de PostgreSQL (`pg_dump`, `psql`, `initdb`), de una versión igual o superior a la de Neon. En Windows se buscan en `C:\Program Files\PostgreSQL`; en otro sitio, indicar la carpeta con `PG_BIN`.

```powershell
node scripts/db-backup.mjs
```

Pide la cadena de Neon (sin _connection pooling_) sin mostrarla, guarda `airova-<fecha UTC>.dump` en la carpeta `airova-backups` del usuario (otra con `BACKUP_DIR`) y **la comprueba**: la restaura en un PostgreSQL temporal, cuenta las filas y lo borra. No usa ni modifica el servicio de PostgreSQL del equipo.

- `node scripts/db-backup.mjs verify "<archivo>"` vuelve a comprobar una copia ya hecha.
- Las copias son manuales: hacer una antes de cada cambio importante y con la frecuencia con la que se acepte perder datos.
- El archivo contiene datos personales y hashes de contraseñas, **sin cifrar**: no subirlo al repositorio y guardar una segunda copia en un lugar privado.

### Restaurar

Crear en Neon una base **nueva y vacía**, y ejecutar con su cadena:

```powershell
node scripts/db-backup.mjs restore "C:\ruta\a\airova-fecha.dump"
```

El script se niega a escribir sobre una base que ya tenga tablas y restaura en una sola transacción. Después, cambiar `DATABASE_URL` en Render por la de la base restaurada y ejecutar `verify-deploy.mjs`.

## Otros proveedores: web y API bajo el mismo sitio

La sesión se renueva con una cookie `SameSite=Lax`: el navegador solo la envía si la web y la API están en el mismo sitio.

| Opción                 | Web                       | API                                               | Ajustes                                                                                                |
| ---------------------- | ------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Subdominios            | `https://app.ejemplo.com` | `https://api.ejemplo.com`                         | `WEB_ORIGIN=https://app.ejemplo.com`, `VITE_API_URL=https://api.ejemplo.com`                           |
| Un dominio con prefijo | `https://ejemplo.com`     | `https://ejemplo.com/api` (el proxy quita `/api`) | `WEB_ORIGIN=https://ejemplo.com`, `VITE_API_URL=https://ejemplo.com/api`, `AUTH_COOKIE_PATH=/api/auth` |

Dominios sin relación entre sí (por ejemplo, dos subdominios de un dominio compartido de un proveedor) **no** funcionan sin cambiar la cookie a `SameSite=None` y añadir protección CSRF.

## API

Variables de producción:

- `NODE_ENV=production` (obligatoria; activa `Secure` en la cookie, así que hace falta HTTPS).
- `DATABASE_URL`, `JWT_ACCESS_SECRET` (distinto del de desarrollo) y `WEB_ORIGIN` (obligatoria).
- `TRUST_PROXY_HOPS`: número de proxys delante de la API (normalmente 1). Con 0 detrás de un proxy, todos los usuarios comparten el límite de peticiones; con un número mayor que el real, un cliente puede falsear su IP.

Pasos de publicación, en una máquina con **todas** las dependencias (`prisma`, `tsx` y `dotenv` son de desarrollo y solo se usan aquí):

```sh
npm ci
npm run build --workspace @airova/api
npm run db:deploy --workspace @airova/api
npm run db:seed --workspace @airova/api   # solo la primera vez, con SEED_SAMPLE_DATA=false
npm run start --workspace @airova/api
```

El límite de intentos por cuenta vive en memoria: con varias instancias de la API cada una cuenta por separado.

## Web

```sh
VITE_API_URL=https://api.ejemplo.com npm run build --workspace @airova/web
```

El resultado está en `apps/web/dist`. El servidor debe devolver `index.html` para cualquier ruta que no sea un archivo (en nginx: `try_files $uri /index.html;`).

## Antes de abrir al público

- Copias de seguridad de la base de datos (ver arriba).
- HTTPS en la web y en la API.
- No publicar el puerto de PostgreSQL.
