# Despliegue

Todavía no hay un proveedor elegido. Esta guía recoge lo que la aplicación necesita en cualquiera.

## Forma recomendada: web y API bajo el mismo sitio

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

- Copias de seguridad de la base de datos.
- HTTPS en la web y en la API.
- No publicar el puerto de PostgreSQL.
