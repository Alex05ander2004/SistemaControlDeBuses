const SECTIONS: Record<string, string> = {
  '': 'Dashboard',
  login: 'Iniciar sesión',
  usuarios: 'Usuarios',
  buses: 'Buses',
  rutas: 'Rutas',
  horarios: 'Horarios',
  turnos: 'Turnos',
  asistencia: 'Asistencia',
  reportes: 'Reportes',
  conductor: 'Mis turnos',
  colaborador: 'Mis turnos',
  perfil: 'Perfil',
};

/** Título de la pestaña: cada pantalla se distingue en el historial y al lector de pantalla. */
export function pageTitle(pathname: string): string {
  const [section = '', ...rest] = pathname.split('/').filter(Boolean);
  const last = rest.at(-1);
  const action = last === 'nuevo' ? 'Nuevo' : last === 'editar' ? 'Editar' : last && 'Detalle';
  return [action, SECTIONS[section], 'AIROVA'].filter(Boolean).join(' · ');
}
