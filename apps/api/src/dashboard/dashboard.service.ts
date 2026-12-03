import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AttendanceService,
  summarize,
  type AttendanceSummary,
  type OverviewItemDto,
} from '../attendance/attendance.service';
import { addDays, dateOnly, todayIn } from '../common/dates';
import type { Env } from '../config/env';
import type { BusStatus } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export const WEEK_DAYS = 7;

export interface DashboardDto {
  /** Hoy en la zona de la app. */
  date: string;
  buses: Record<'active' | 'maintenance' | 'retired', number>;
  /** Turnos activos de hoy, por hora de salida. */
  shifts: OverviewItemDto[];
  /** Asistencia de los últimos 7 días, del más antiguo a hoy. */
  week: (AttendanceSummary & { date: string })[];
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly attendance: AttendanceService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async summary(): Promise<DashboardDto> {
    const today = todayIn(this.config.get('APP_TIMEZONE', { infer: true }));
    const dates = Array.from({ length: WEEK_DAYS }, (_, i) => addDays(today, i - WEEK_DAYS + 1));

    const buses = await this.prisma.bus.groupBy({ by: ['status'], _count: { _all: true } });
    const count = (status: BusStatus) =>
      buses.find((group) => group.status === status)?._count._all ?? 0;

    const { items } = await this.attendance.overview(today);
    const rows = await this.prisma.shiftPassenger.findMany({
      where: {
        shift: {
          active: true,
          schedule: { date: { gte: dateOnly(dates[0]), lte: dateOnly(today) } },
        },
      },
      select: { attendance: true, shift: { select: { schedule: { select: { date: true } } } } },
    });

    return {
      date: today,
      buses: {
        active: count('ACTIVE'),
        maintenance: count('MAINTENANCE'),
        retired: count('RETIRED'),
      },
      shifts: items,
      week: dates.map((date) => ({
        date,
        ...summarize(
          rows.filter((row) => row.shift.schedule.date.toISOString().slice(0, 10) === date),
        ),
      })),
    };
  }
}
