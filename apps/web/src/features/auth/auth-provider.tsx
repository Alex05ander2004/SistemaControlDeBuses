import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AUTH_EXPIRED_EVENT, setRefreshHandler } from '@/lib/api';
import * as authService from './auth-service';
import { AuthContext, type AuthContextValue } from './auth-context';
import type { AuthUser, LoginCredentials } from './types';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthContextValue['status']>('loading');
  // Los datos en caché pertenecen a una cuenta: se vacían cada vez que cambia quién usa la app.
  const queryClient = useQueryClient();
  const userRef = useRef<AuthUser | null>(null);
  // La referencia se actualiza junto con el estado (no en un efecto posterior) para que el manejador
  // de renovación compare siempre con la cuenta que se está mostrando.
  const setUser = useCallback((next: AuthUser | null) => {
    userRef.current = next;
    setUserState(next);
  }, []);

  // Ante un 401 en cualquier petición, apiFetch renueva la sesión con la cookie de refresh.
  useEffect(() => {
    setRefreshHandler(async () => {
      const restored = await authService.restoreSession();
      if (!restored) return false;
      const current = userRef.current;
      if (current && restored.id !== current.id) {
        // En otra pestaña se inició sesión con otra cuenta.
        queryClient.clear();
        setUser(restored);
        return 'changed';
      }
      return true;
    });
    return () => setRefreshHandler(null);
  }, [queryClient, setUser]);

  useEffect(() => {
    let active = true;
    authService.restoreSession().then((restored) => {
      if (!active) return;
      setUser(restored);
      setStatus(restored ? 'authenticated' : 'anonymous');
    });
    return () => {
      active = false;
    };
  }, [setUser]);

  // La sesión caducó y no se pudo renovar: se limpia el estado y los guards llevan al login.
  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      setStatus('anonymous');
      queryClient.clear();
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, [queryClient, setUser]);

  const login = useCallback(
    async (credentials: LoginCredentials) => {
      const loggedIn = await authService.login(credentials);
      queryClient.clear();
      setUser(loggedIn);
      setStatus('authenticated');
      return loggedIn;
    },
    [queryClient, setUser],
  );

  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
    setStatus('anonymous');
    queryClient.clear();
  }, [queryClient, setUser]);

  const value = useMemo(() => ({ user, status, login, logout }), [user, status, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
