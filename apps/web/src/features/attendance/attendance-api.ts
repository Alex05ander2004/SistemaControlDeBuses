import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Attendance, ShiftDetail } from '@/features/shifts/types';
import { apiFetch } from '@/lib/api';
import type {
  AttendanceOverview,
  DriverShiftDetail,
  MarkedPassenger,
  MyShift,
  MyShiftsQuery,
} from './types';

interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

function toQueryString(query: object): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  return params.toString();
}

/** Turnos propios: el conductor ve los que conduce y el colaborador los suyos como pasajero. */
export function useMyShifts(query: MyShiftsQuery) {
  return useQuery({
    queryKey: ['attendance', 'my-shifts', query],
    queryFn: () => apiFetch<Page<MyShift>>(`/my/shifts?${toQueryString(query)}`),
    placeholderData: keepPreviousData,
  });
}

export function useDriverShift(id: string | undefined) {
  return useQuery({
    queryKey: ['attendance', 'driver-shift', id],
    queryFn: () => apiFetch<DriverShiftDetail>(`/my/shifts/${id}`),
    enabled: Boolean(id),
  });
}

/** Sin `date` el servidor usa "hoy" en su zona horaria y devuelve la fecha resultante. */
export function useAttendanceOverview(date?: string) {
  return useQuery({
    queryKey: ['attendance', 'overview', date ?? 'today'],
    queryFn: () =>
      apiFetch<AttendanceOverview>(`/attendance/overview${date ? `?date=${date}` : ''}`),
    placeholderData: keepPreviousData,
  });
}

type DetailCache = Pick<ShiftDetail, 'passengers'> | undefined;

/**
 * Marca la asistencia de un pasajero. La interfaz se actualiza al instante (en la vista del
 * conductor y en el detalle del administrador) y se revierte si el servidor rechaza el cambio.
 */
export function useMarkAttendance(shiftId: string) {
  const queryClient = useQueryClient();
  const detailKeys = [
    ['attendance', 'driver-shift', shiftId],
    ['shifts', 'detail', shiftId],
  ] as const;

  function patchPassenger(
    key: (typeof detailKeys)[number],
    workerId: string,
    change: Pick<ShiftDetail['passengers'][number], 'attendance' | 'markedAt'>,
  ) {
    queryClient.setQueryData<DetailCache>(key, (old) =>
      old
        ? {
            ...old,
            passengers: old.passengers.map((passenger) =>
              passenger.workerId === workerId ? { ...passenger, ...change } : passenger,
            ),
          }
        : old,
    );
  }

  const mutationKey = ['attendance', 'mark', shiftId];

  return useMutation({
    mutationKey,
    // Las marcas de un mismo turno se envían de una en una y en orden.
    scope: { id: mutationKey.join('/') },
    mutationFn: ({ workerId, attendance }: { workerId: string; attendance: Attendance }) =>
      apiFetch<MarkedPassenger>(`/shifts/${shiftId}/passengers/${workerId}/attendance`, {
        method: 'PATCH',
        body: JSON.stringify({ attendance }),
      }),
    onMutate: async ({ workerId, attendance }) => {
      await Promise.all(detailKeys.map((queryKey) => queryClient.cancelQueries({ queryKey })));
      const markedAt = attendance === 'PENDING' ? null : new Date().toISOString();
      const previous = detailKeys.map((key) => {
        const passenger = queryClient
          .getQueryData<DetailCache>(key)
          ?.passengers.find((p) => p.workerId === workerId);
        patchPassenger(key, workerId, { attendance, markedAt });
        return [key, passenger] as const;
      });
      return { previous };
    },
    // Solo se revierte el pasajero que falló: los demás pueden tener cambios en camino.
    onError: (_error, { workerId }, context) => {
      for (const [key, passenger] of context?.previous ?? []) {
        if (passenger) {
          const { attendance, markedAt } = passenger;
          patchPassenger(key, workerId, { attendance, markedAt });
        }
      }
    },
    onSettled: () => {
      // Se recarga al terminar la última: antes, el servidor aún no tiene las marcas pendientes.
      if (queryClient.isMutating({ mutationKey }) > 1) return;
      void queryClient.invalidateQueries({ queryKey: ['attendance'] });
      void queryClient.invalidateQueries({ queryKey: ['shifts'] });
    },
  });
}
