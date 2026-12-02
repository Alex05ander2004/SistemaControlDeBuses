# @airova/web

Frontend de AIROVA: React 19 + Vite + TypeScript + Tailwind v4. Componentes base al estilo shadcn/ui (`src/components/ui`), tokens de diseño en `src/index.css` (tomados de `docs/design/stitch/design-system/DESIGN.md`).

## Comandos (desde la raíz del monorepo)

```sh
npm run dev:web          # servidor de desarrollo en http://localhost:5173
npm run lint --workspace @airova/web
npm test --workspace @airova/web
npm run build --workspace @airova/web
```

Para construir hace falta `VITE_API_URL` (dirección pública de la API). En local, en PowerShell: `$env:VITE_API_URL='http://localhost:3001'`. Ver [Despliegue](../../docs/despliegue.md).

## Sesión

La web usa la API real (ver la puesta en marcha en el README de la raíz) y debe abrirse en `http://localhost:5173`: la API solo acepta ese origen. El token de acceso vive en memoria y la sesión se renueva con una cookie `httpOnly`. La caché de datos se vacía al entrar, al salir, al expirar y si otra pestaña cambia de cuenta.

Para trabajar en la interfaz sin API se puede activar un login simulado creando `.env.development.local` con `VITE_MOCK_AUTH=true` (usuarios `admin`, `conductor` y `colaborador`, cualquier contraseña). Solo funciona en desarrollo.

## Estructura

- `src/features/<modulo>`: páginas, servicios y hooks de cada módulo
- `src/components`: UI compartida (`ui/`, `layout/`)
- `src/lib`: utilidades y cliente HTTP (el token de acceso vive solo en memoria)
- `src/router.tsx`: rutas y guards por rol (solo UX; la seguridad real es de la API)
