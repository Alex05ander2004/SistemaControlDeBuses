import { LogOut, Menu, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Brand } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/auth-context';
import { ROLE_LABEL } from '@/features/auth/types';
import { pageTitle } from '@/lib/page-title';
import { useModalFocus } from '@/lib/use-modal-focus';
import { cn } from '@/lib/utils';
import { NAV_ITEMS } from './nav-items';

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [openPath, setOpenPath] = useState<string | null>(null);
  // El menú móvil se cierra solo al navegar: queda abierto únicamente en la ruta donde se abrió.
  const menuOpen = openPath === location.pathname;
  const menuRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const previousPath = useRef(location.pathname);
  const closeMenu = useCallback(() => setOpenPath(null), []);
  useModalFocus(menuOpen, menuRef, closeRef, closeMenu);

  // Al navegar sin recargar, el foco pasa al contenido nuevo y cambia el título.
  useEffect(() => {
    document.title = pageTitle(location.pathname);
    if (previousPath.current !== location.pathname) {
      previousPath.current = location.pathname;
      mainRef.current?.focus({ preventScroll: true });
    }
  }, [location.pathname]);

  // En escritorio el menú móvil está oculto: no debe seguir reteniendo el foco.
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 64rem)');
    desktop.addEventListener('change', closeMenu);
    return () => desktop.removeEventListener('change', closeMenu);
  }, [closeMenu]);

  if (!user) return null;

  const items = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  // El conductor trabaja desde el teléfono: sus secciones van abajo, al alcance del pulgar.
  const bottomBar = user.role === 'DRIVER';

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  const nav = (
    <nav aria-label="Principal" className="flex flex-1 flex-col gap-1 px-3 py-4">
      {items.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to + label}
          to={to}
          end={end}
          className={({ isActive }) =>
            cn(
              'flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
              isActive
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )
          }
        >
          <Icon className="size-5" aria-hidden />
          {label}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[240px_1fr]">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-modal"
        onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus();
        }}
      >
        Saltar al contenido
      </a>

      {/* Sidebar de escritorio */}
      <aside className="hidden border-r bg-card lg:flex lg:flex-col">
        <Brand className="px-4 py-5" />
        {nav}
      </aside>

      {/* Menú móvil */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            aria-hidden
            className="absolute inset-0 bg-foreground/40 backdrop-blur-sm"
            onClick={closeMenu}
          />
          <aside
            ref={menuRef}
            role="dialog"
            aria-modal="true"
            aria-label="Menú"
            className="relative flex h-full w-64 flex-col bg-card shadow-modal"
          >
            <div className="flex items-center justify-between pr-2">
              <Brand className="px-4 py-5" />
              <Button
                ref={closeRef}
                variant="ghost"
                size="icon"
                aria-label="Cerrar menú"
                onClick={closeMenu}
              >
                <X className="size-5" />
              </Button>
            </div>
            {nav}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b bg-card/90 px-4 backdrop-blur lg:px-8">
          {!bottomBar && (
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label="Abrir menú"
              onClick={() => setOpenPath(location.pathname)}
            >
              <Menu className="size-5" />
            </Button>
          )}
          <div className="ml-auto flex items-center gap-4">
            <div className="text-right leading-tight">
              <p className="text-sm font-semibold">{user.fullName}</p>
              <p className="text-xs text-muted-foreground">{ROLE_LABEL[user.role]}</p>
            </div>
            <Button variant="secondary" size="sm" onClick={handleLogout}>
              <LogOut className="size-4" aria-hidden />
              Salir
            </Button>
          </div>
        </header>
        {user.isDemo && (
          <p
            role="note"
            className="border-b bg-muted px-4 py-2 text-center text-sm text-foreground lg:px-8"
          >
            {user.role === 'DRIVER'
              ? 'Cuenta de prueba: puedes marcar asistencia; el resto es de solo lectura.'
              : 'Cuenta de prueba de solo lectura: los cambios no se guardan.'}
          </p>
        )}
        <main
          ref={mainRef}
          id="contenido"
          tabIndex={-1}
          className={cn('flex-1 p-4 focus:outline-none lg:p-8', bottomBar && 'pb-24 lg:pb-8')}
        >
          {/* La clave remonta la página si cambia la cuenta: sin estado ni datos de la anterior. */}
          <Outlet key={user.id} />
        </main>
        {bottomBar && (
          <nav
            aria-label="Navegación inferior"
            className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
          >
            {items.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'flex h-16 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium',
                    isActive ? 'text-primary' : 'text-muted-foreground',
                  )
                }
              >
                <Icon className="size-6" aria-hidden />
                {label}
              </NavLink>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
