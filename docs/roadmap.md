# Roadmap

| Fase | Contenido                                                                                                 | Estado    |
| ---- | --------------------------------------------------------------------------------------------------------- | --------- |
| 0    | Fundamentos: monorepo, convenciones, Docker, CI, ADR, docs                                                | Hecha     |
| 1    | Diseño: requisitos, modelo ER, sistema de diseño (Stitch), scaffold de `web`                              | Hecha     |
| 2    | Backend base: scaffold NestJS, Prisma, migraciones, seed, auth + RBAC                                     | Hecha     |
| 3    | Módulos (vertical API + UI + tests): Usuarios → Buses → Rutas → Horarios → Turnos → Asistencia → Reportes | Hecha     |
| 4    | Calidad: revisión de código, auditoría de seguridad, E2E, accesibilidad                                   | En curso  |
| 5    | Despliegue y documentación final                                                                          | Pendiente |

## Extras previstos (tras el MVP)

- Dashboard con métricas
- Reportes exportables (PDF/CSV)
- Auditoría de cambios
- Validación de choques: un chofer o bus no puede estar en dos turnos solapados

## Criterio de "hecho" por módulo

Migración aplicada, endpoints con validación y guards por rol, UI con estados de carga/error/vacío, tests de API y un flujo E2E.

## Avance de la Fase 3

| Módulo     | Estado |
| ---------- | ------ |
| Usuarios   | Hecho  |
| Buses      | Hecho  |
| Rutas      | Hecho  |
| Horarios   | Hecho  |
| Turnos     | Hecho  |
| Asistencia | Hecho  |
| Reportes   | Hecho  |

## Avance de la Fase 4

| Tarea                                              | Estado    |
| -------------------------------------------------- | --------- |
| Revisión de seguridad y código, y sus correcciones | Hecho     |
| Pruebas de extremo a extremo (Playwright)          | Hecho     |
| Barra inferior en móvil para el conductor          | Pendiente |
| Dashboard con datos reales                         | Pendiente |
