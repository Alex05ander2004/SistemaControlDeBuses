import { createBrowserRouter, Navigate, type RouteObject } from 'react-router-dom';
import { AppLayout } from '@/components/layout/app-layout';
import { PlaceholderPage } from '@/components/placeholder-page';
import { LoginPage } from '@/features/auth/login-page';
import { RedirectIfAuthenticated, RequireAuth } from '@/features/auth/route-guards';
import { AttendanceOverviewPage } from '@/features/attendance/attendance-overview-page';
import { DriverShiftPage } from '@/features/attendance/driver-shift-page';
import { DriverShiftsPage } from '@/features/attendance/driver-shifts-page';
import { WorkerShiftsPage } from '@/features/attendance/worker-shifts-page';
import { BusFormPage } from '@/features/buses/bus-form-page';
import { BusesPage } from '@/features/buses/buses-page';
import { DashboardPage } from '@/features/dashboard/dashboard-page';
import { ShiftDetailPage } from '@/features/shifts/shift-detail-page';
import { ShiftFormPage } from '@/features/shifts/shift-form-page';
import { ShiftsPage } from '@/features/shifts/shifts-page';
import { ReportFormPage } from '@/features/reports/report-form-page';
import { ReportsPage } from '@/features/reports/reports-page';
import { RouteFormPage } from '@/features/routes/route-form-page';
import { RoutesPage } from '@/features/routes/routes-page';
import { ScheduleFormPage } from '@/features/schedules/schedule-form-page';
import { SchedulesPage } from '@/features/schedules/schedules-page';
import { UserFormPage } from '@/features/users/user-form-page';
import { UsersPage } from '@/features/users/users-page';

// Los formularios llevan `key`: sin ella React reutiliza el de edición al abrir uno nuevo.
export const routes: RouteObject[] = [
  {
    element: <RedirectIfAuthenticated />,
    children: [{ path: '/login', element: <LoginPage /> }],
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          {
            element: <RequireAuth roles={['ADMIN']} />,
            children: [
              { index: true, element: <DashboardPage /> },
              { path: 'usuarios', element: <UsersPage /> },
              { path: 'usuarios/nuevo', element: <UserFormPage key="new" /> },
              { path: 'usuarios/:id/editar', element: <UserFormPage key="edit" /> },
              { path: 'buses', element: <BusesPage /> },
              { path: 'buses/nuevo', element: <BusFormPage key="new" /> },
              { path: 'buses/:id/editar', element: <BusFormPage key="edit" /> },
              { path: 'rutas', element: <RoutesPage /> },
              { path: 'rutas/nuevo', element: <RouteFormPage key="new" /> },
              { path: 'rutas/:id/editar', element: <RouteFormPage key="edit" /> },
              { path: 'horarios', element: <SchedulesPage /> },
              { path: 'horarios/nuevo', element: <ScheduleFormPage key="new" /> },
              { path: 'horarios/:id/editar', element: <ScheduleFormPage key="edit" /> },
              { path: 'turnos', element: <ShiftsPage /> },
              { path: 'turnos/nuevo', element: <ShiftFormPage key="new" /> },
              { path: 'turnos/:id', element: <ShiftDetailPage /> },
              { path: 'turnos/:id/editar', element: <ShiftFormPage key="edit" /> },
              { path: 'asistencia', element: <AttendanceOverviewPage /> },
              { path: 'reportes', element: <ReportsPage /> },
              { path: 'reportes/nuevo', element: <ReportFormPage key="new" /> },
              { path: 'reportes/:id/editar', element: <ReportFormPage key="edit" /> },
            ],
          },
          {
            element: <RequireAuth roles={['DRIVER']} />,
            children: [
              { path: 'conductor', element: <DriverShiftsPage /> },
              { path: 'conductor/turnos/:id', element: <DriverShiftPage /> },
            ],
          },
          {
            element: <RequireAuth roles={['WORKER']} />,
            children: [{ path: 'colaborador', element: <WorkerShiftsPage /> }],
          },
          {
            element: <RequireAuth roles={['DRIVER', 'WORKER']} />,
            children: [{ path: 'perfil', element: <PlaceholderPage title="Perfil" /> }],
          },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
];

export const router = createBrowserRouter(routes);
