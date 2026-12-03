import { useQuery } from '@tanstack/react-query';
import type { AttendanceSummary, OverviewShift } from '@/features/attendance/types';
import { apiFetch } from '@/lib/api';

export type DayAttendance = AttendanceSummary & { date: string };

export interface Dashboard {
  /** Hoy según el servidor (AAAA-MM-DD). */
  date: string;
  buses: { active: number; maintenance: number; retired: number };
  shifts: OverviewShift[];
  week: DayAttendance[];
}

export function useDashboard() {
  return useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiFetch<Dashboard>('/dashboard'),
    // Resume datos que cambian desde otras pantallas: se recarga cada vez que se abre.
    refetchOnMount: 'always',
  });
}
