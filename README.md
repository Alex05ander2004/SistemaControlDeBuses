# AIROVA - Sistema de Control de Buses

Plataforma web para administrar buses, rutas, horarios y turnos, y registrar la asistencia de los trabajadores transportados. Reescritura completa de un proyecto académico, con arquitectura por capas, base de datos versionada y control de acceso por roles.

> Estado: Fases 0 a 4 completas (módulos, seguridad, pruebas de extremo a extremo y accesibilidad). Publicado en <https://airova-buses-web.onrender.com> con el plan gratuito: la primera visita puede tardar cerca de un minuto. Ver [Roadmap](docs/roadmap.md) y [Despliegue](docs/despliegue.md).

## Funciones

| Rol    | Puede                                                                                                                         |
| ------ | ----------------------------------------------------------------------------------------------------------------------------- |
| ADMIN  | Gestionar usuarios, buses, rutas, horarios y turnos; asignar pasajeros; corregir asistencia; ver reportes y exportarlos a CSV |
| DRIVER | Ver sus turnos y marcar la asistencia de los pasajeros                                                                        |
| WORKER | Ver sus turnos y el estado de su asistencia                                                                                   |

## Stack

React + Vite + TypeScript · NestJS · Prisma · PostgreSQL 16 · JWT · Docker Compose · GitHub Actions

## Requisitos

- Node.js 22.12 o superior (ver `.nvmrc`)
- Docker Desktop (para PostgreSQL local)

## Puesta en marcha

1. Copia la configuración y completa los secretos:

   ```sh
   cp .env.example .env
   ```

   Cambia `POSTGRES_PASSWORD` (y la misma clave dentro de `DATABASE_URL`), genera `JWT_ACCESS_SECRET` con `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` y define `SEED_ADMIN_PASSWORD` (mínimo 12 caracteres). `NODE_ENV` es obligatorio (en local, `development`).

2. Levanta PostgreSQL, con Docker (`docker compose up -d db`; escucha solo en `127.0.0.1:5433`, para no chocar con un PostgreSQL local en el 5432) o con un PostgreSQL propio. En ese caso crea la base y el usuario y ajusta `DATABASE_URL`:

   ```sql
   CREATE USER airova WITH PASSWORD 'tu_clave';
   CREATE DATABASE airova OWNER airova;
   ```

3. Instala, migra y carga el usuario administrador:

   ```sh
   npm install
   npm run db:deploy --workspace @airova/api
   npm run db:seed --workspace @airova/api
   ```

4. Arranca la API y la web, cada una en su terminal:

   ```sh
   npm run dev:api   # http://localhost:3001
   npm run dev:web   # http://localhost:5173
   ```

Inicia sesión con el usuario `admin` (o `SEED_ADMIN_USERNAME`) y la contraseña de `SEED_ADMIN_PASSWORD`. Con `SEED_SAMPLE_DATA=true` (solo para desarrollo) el seed crea además un conductor y un colaborador (`conductor` y `colaborador`, con la contraseña de `SEED_SAMPLE_PASSWORD`), buses, una ruta y un turno para el día de hoy. No se permite en producción.

## Pruebas

```sh
npm test
```

Los tests de la API usan PostgreSQL embebido (PGlite) con las migraciones reales: no necesitan Docker ni una base de datos externa.

Pruebas de extremo a extremo (Playwright):

```sh
npm run test:e2e
```

Construyen la API y la web, las levantan en los puertos 3101 y 5174 sobre una base embebida que se descarta al terminar, y las recorren con el Edge instalado (en CI, Chrome). No tocan la base de desarrollo ni necesitan Docker. Con otro navegador: `E2E_BROWSER_CHANNEL=chrome`.

## Documentación

- [API: endpoints y reglas de negocio](apps/api/README.md)
- [Web](apps/web/README.md)
- [Despliegue](docs/despliegue.md)
- [Roadmap](docs/roadmap.md)
- [Requisitos](docs/requirements.md)
- [Modelo de datos](docs/data-model.md)
- [Decisiones de arquitectura (ADR)](docs/adr/)
- [Prompt de diseño para Stitch](docs/design/stitch-prompt.md)

## Autores

Proyecto original: Añazco Huamanquispe, Andre · Vilca Quispe, Frank's Javier · Huisa Perez, Willy Alexander · Huichi Santander, Gersson A. · Jaita Chura, José Manuel.
