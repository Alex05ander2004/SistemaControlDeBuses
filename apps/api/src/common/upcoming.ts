import { dateOnly, todayIn } from './dates';

/**
 * Turnos activos de hoy en adelante: los únicos que impiden dar de baja o cambiar un recurso.
 * Los turnos pasados son historial y no bloquean nada.
 */
export function upcomingShifts(timeZone: string) {
  return { active: true, schedule: { date: { gte: dateOnly(todayIn(timeZone)) } } };
}
