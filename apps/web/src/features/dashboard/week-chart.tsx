import { formatScheduleDate } from '@/features/schedules/types';
import { cn } from '@/lib/utils';
import type { DayAttendance } from './dashboard-api';

const SERIES = [
  { key: 'present', label: 'Asistieron', color: 'bg-success' },
  { key: 'absent', label: 'Faltaron', color: 'bg-danger' },
  { key: 'pending', label: 'Pendientes', color: 'bg-border' },
] as const;

const PLOT_HEIGHT = 160;
const totalOf = (day: DayAttendance) => day.present + day.absent + day.pending;
const detail = (day: DayAttendance) =>
  [
    formatScheduleDate(day.date),
    ...SERIES.map((series) => `${series.label}: ${day[series.key]}`),
  ].join('\n');

/** Columnas apiladas de pasajeros por día. La tabla oculta ofrece los mismos datos sin gráfico. */
export function WeekChart({ week }: { week: DayAttendance[] }) {
  const max = Math.max(1, ...week.map(totalOf));

  return (
    <div className="space-y-4">
      <ul className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        {SERIES.map((series) => (
          <li key={series.key} className="flex items-center gap-1.5">
            <span className={cn('size-2.5 rounded-sm', series.color)} aria-hidden />
            {series.label}
          </li>
        ))}
      </ul>

      <div className="flex items-end gap-2" aria-hidden>
        {week.map((day) => {
          const visible = SERIES.filter((series) => day[series.key] > 0);
          return (
            <div key={day.date} className="group relative flex flex-1 flex-col items-center gap-1">
              <span className="tnum text-xs font-medium">{totalOf(day)}</span>
              <div
                className="flex w-full max-w-6 flex-col-reverse justify-start gap-0.5 border-b"
                style={{ height: PLOT_HEIGHT }}
              >
                {visible.map((series, index) => (
                  <div
                    key={series.key}
                    className={cn(series.color, index === visible.length - 1 && 'rounded-t')}
                    style={{ height: `${(day[series.key] / max) * 100}%` }}
                  />
                ))}
              </div>
              {/* El primer vistazo es el total; el desglose aparece al pasar el cursor. */}
              <span className="pointer-events-none absolute bottom-full z-10 mb-1 hidden w-max whitespace-pre-line rounded-lg border bg-card px-2 py-1 text-xs shadow-popover group-hover:block">
                {detail(day)}
              </span>
              <span className="text-xs capitalize text-muted-foreground">
                {formatScheduleDate(day.date).split(' ').slice(0, 2).join(' ')}
              </span>
            </div>
          );
        })}
      </div>

      <table className="sr-only">
        <caption>Asistencia de los últimos 7 días</caption>
        <thead>
          <tr>
            <th>Día</th>
            {SERIES.map((series) => (
              <th key={series.key}>{series.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {week.map((day) => (
            <tr key={day.date}>
              <th>{formatScheduleDate(day.date)}</th>
              {SERIES.map((series) => (
                <td key={series.key}>{day[series.key]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
