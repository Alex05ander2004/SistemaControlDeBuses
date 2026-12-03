import {
  ArrowRight,
  Bus,
  CalendarDays,
  ClipboardCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { formatScheduleDate } from '@/features/schedules/types';
import { OccupancyBar } from '@/features/shifts/occupancy-bar';
import { useDashboard, type Dashboard } from './dashboard-api';
import { WeekChart } from './week-chart';

interface StatCardProps {
  label: string;
  icon: LucideIcon;
  tint: string;
  value: string;
  hint: string;
}

function StatCard({ label, icon: Icon, tint, value, hint }: StatCardProps) {
  return (
    <Card className="p-5" role="group" aria-label={label}>
      <div className="flex items-start justify-between">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <div className={`flex size-8 items-center justify-center rounded-lg ${tint}`}>
          <Icon className="size-4" aria-hidden />
        </div>
      </div>
      <p className="tnum mt-3 text-[28px] font-semibold leading-[34px] tracking-tight">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </Card>
  );
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function stats({ buses, shifts }: Dashboard): StatCardProps[] {
  const sum = (pick: (shift: Dashboard['shifts'][number]) => number) =>
    shifts.reduce((total, shift) => total + pick(shift), 0);
  const passengers = sum((shift) => shift.passengerCount);
  const seats = sum((shift) => shift.bus.seats);
  const present = sum((shift) => shift.summary.present);
  const marked = present + sum((shift) => shift.summary.absent);

  return [
    {
      label: 'Buses activos',
      icon: Bus,
      tint: 'bg-primary-soft text-primary',
      value: `${buses.active} / ${buses.active + buses.maintenance}`,
      hint: `${buses.maintenance} en mantenimiento`,
    },
    {
      label: 'Turnos de hoy',
      icon: CalendarDays,
      tint: 'bg-warning-soft text-warning',
      value: String(shifts.length),
      hint: shifts.length === 0 ? 'No hay salidas programadas' : 'Turnos activos',
    },
    {
      label: 'Pasajeros de hoy',
      icon: Users,
      tint: 'bg-info-soft text-info',
      value: String(passengers),
      hint: seats === 0 ? 'Sin asientos en uso' : `de ${plural(seats, 'asiento', 'asientos')}`,
    },
    {
      label: 'Asistencia del día',
      icon: ClipboardCheck,
      tint: 'bg-success-soft text-success-soft-foreground',
      value: marked === 0 ? '—' : `${Math.round((present / marked) * 100)} %`,
      hint:
        marked === 0 ? 'Todavía sin marcas' : `${present} de ${plural(marked, 'marca', 'marcas')}`,
    },
  ];
}

/** Estado del marcado: no hay seguimiento del vehículo, solo lo que registra el conductor. */
function MarkStatus({ shift }: { shift: Dashboard['shifts'][number] }) {
  if (shift.passengerCount === 0) return <Badge>Sin pasajeros</Badge>;
  if (shift.summary.pending === 0) return <Badge tone="success">Marcado completo</Badge>;
  return <Badge tone="info">{shift.summary.pending} por marcar</Badge>;
}

export function DashboardPage() {
  const dashboard = useDashboard();
  const data = dashboard.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          {data
            ? `Resumen de hoy, ${formatScheduleDate(data.date)}.`
            : 'Resumen operativo de la flota y los turnos.'}
        </p>
      </div>

      {dashboard.isPending && <p className="text-muted-foreground">Cargando resumen…</p>}
      {dashboard.isError && (
        <div
          role="alert"
          className="rounded-lg bg-danger-soft px-3 py-3 text-sm text-danger-soft-foreground"
        >
          No se pudo cargar el resumen.{' '}
          <button
            type="button"
            className="font-medium underline"
            onClick={() => dashboard.refetch()}
          >
            Reintentar
          </button>
        </div>
      )}

      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {stats(data).map((stat) => (
              <StatCard key={stat.label} {...stat} />
            ))}
          </div>

          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
            <Card className="p-5">
              <h2 className="text-lg font-semibold">Asistencia de los últimos 7 días</h2>
              <p className="mb-4 text-sm text-muted-foreground">Pasajeros asignados por día.</p>
              <WeekChart week={data.week} />
              <Link to="/reportes" className="mt-4 inline-block text-sm font-medium text-primary">
                Ver reportes
              </Link>
            </Card>

            <Card className="overflow-hidden">
              <h2 className="border-b p-5 text-lg font-semibold">Turnos de hoy</h2>
              {data.shifts.length === 0 && (
                <p className="px-5 py-10 text-center text-muted-foreground">
                  No hay turnos para hoy.{' '}
                  <Link to="/turnos/nuevo" className="font-medium text-primary">
                    Crear turno
                  </Link>
                </p>
              )}
              <ul className="divide-y">
                {data.shifts.map((shift) => (
                  <li key={shift.id}>
                    <Link
                      to={`/turnos/${shift.id}`}
                      className="block px-5 py-4 hover:bg-muted/60 focus-visible:-outline-offset-2"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <p className="tnum text-lg font-semibold">{shift.schedule.departureTime}</p>
                        <MarkStatus shift={shift} />
                      </div>
                      <p className="flex flex-wrap items-center gap-x-2 font-medium">
                        <span>{shift.route.origin}</span>
                        <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
                        <span>{shift.route.destination}</span>
                      </p>
                      <p className="tnum text-sm text-muted-foreground">
                        {shift.bus.plate} · {shift.driver.fullName} · {shift.passengerCount} /{' '}
                        {shift.bus.seats} pasajeros
                      </p>
                      <OccupancyBar
                        passengers={shift.passengerCount}
                        seats={shift.bus.seats}
                        className="mt-2"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
