# Guía de uso

AIROVA tiene tres tipos de usuario: **administrador**, **conductor** y **colaborador** (quien viaja). Cada uno ve solo sus pantallas.

## Entrar

Se ingresa con el usuario o el correo y la contraseña. La sesión se mantiene al recargar la página y se cierra con **Salir**. Tras 10 intentos fallidos, la cuenta queda bloqueada 15 minutos.

No hay registro público ni recuperación de contraseña: las cuentas las crea el administrador, y es quien cambia una contraseña olvidada.

En la versión publicada con el plan gratuito, la primera visita después de un rato sin uso puede tardar cerca de un minuto.

## Cuentas de prueba

Con la demostración activada, el login ofrece `demo.admin`, `demo.conductor` y `demo.colaborador`, con la contraseña a la vista. Sirven para recorrer la aplicación sin cambiar nada: solo el conductor puede marcar asistencia. Tienen viajes de la última semana, de hoy y de mañana.

## Administrador

### Preparar un viaje

Los datos se cargan en este orden, porque cada paso usa el anterior:

1. **Usuarios:** crear conductores y colaboradores. Deben tener entre 18 y 60 años; la contraseña necesita 10 caracteres o más y no puede contener el usuario.
2. **Buses:** placa, marca, modelo y número de asientos (de 10 a 80).
3. **Rutas:** origen y destino. La ida y la vuelta son dos rutas distintas.
4. **Horarios:** fecha, hora de salida y de llegada, dentro del mismo día.
5. **Turnos:** unir ruta, horario, bus y conductor.
6. En la ficha del turno, **Asignar pasajeros**.

![Ficha de un turno con su manifiesto de pasajeros](screenshots/turno.png)

El sistema rechaza lo que no puede cumplirse: un bus, conductor o pasajero en dos turnos a la misma hora, o más pasajeros que asientos.

### El día a día

- **Dashboard:** buses disponibles, turnos y pasajeros de hoy, y la asistencia de los últimos 7 días.
- **Asistencia:** el avance del marcado de cada turno en la fecha elegida.
- **Corregir una marca:** en la ficha del turno, cambiar el estado del pasajero. Solo el administrador puede hacerlo fuera de plazo.

### Reportes

![Reporte de asistencia por rango de fechas](screenshots/reportes.png)

- **Asistencia:** filtrar por fechas (hasta 366 días) y estado, y **Exportar CSV** para abrirlo en Excel. Sin fechas muestra los últimos 30 días.
- **Informes por turno:** notas sobre lo ocurrido en un viaje. No se pueden crear para turnos futuros.

### Dar de baja

Usuarios, buses y rutas **no se borran**: se desactivan o se dan de baja, para conservar el historial. No se puede hacer mientras tengan viajes pendientes; antes hay que cambiar o desactivar esos turnos. Un horario sí se puede eliminar si ningún turno lo usa.

## Conductor

Pensado para usarse desde el teléfono.

<img src="screenshots/conductor.png" alt="Pantalla del conductor para marcar asistencia" width="300">

1. En **Mis turnos**, abrir el viaje.
2. Marcar **Asistió** o **Faltó** para cada pasajero. Pulsar de nuevo la misma opción deshace la marca.
3. Para encontrar a alguien, buscar por nombre o por los últimos 3 dígitos del DNI.

Se puede marcar el día del turno y el siguiente. Después, la corrección la hace un administrador. Tampoco se puede cambiar una marca puesta por un administrador.

## Colaborador

<img src="screenshots/colaborador.png" alt="Lista de viajes del colaborador" width="300">

En **Mis turnos** se ven los próximos viajes con su hora, ruta, bus y conductor, y si la asistencia quedó registrada. No ve a los demás pasajeros.

## Limitaciones actuales

- La pantalla **Perfil** todavía no está disponible.
- No hay fotos de perfil ni asientos numerados.
- No se admiten viajes que crucen la medianoche.
