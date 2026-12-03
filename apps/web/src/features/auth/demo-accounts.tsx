import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api';
import { ROLE_LABEL, type LoginCredentials, type Role } from './types';

interface DemoAccount extends LoginCredentials {
  role: Role;
}

interface Props {
  disabled: boolean;
  onSelect: (credentials: LoginCredentials) => void;
}

/** Credenciales de prueba. No muestra nada si el servidor no tiene la demostración activada. */
export function DemoAccounts({ disabled, onSelect }: Props) {
  const { data } = useQuery({
    queryKey: ['demo-accounts'],
    queryFn: () => apiFetch<{ accounts: DemoAccount[] }>('/auth/demo'),
    staleTime: Infinity,
    // El servidor gratuito tarda en despertar: se insiste antes de darse por vencido.
    retry: 6,
  });
  const accounts = data?.accounts ?? [];
  if (accounts.length === 0) return null;

  return (
    <section aria-labelledby="demo-title" className="space-y-3 rounded-lg border bg-muted p-4">
      <div className="space-y-1">
        <h2 id="demo-title" className="text-sm font-semibold">
          Prueba la aplicación
        </h2>
        <p className="text-sm text-muted-foreground">
          Entra con una cuenta de prueba. Contraseña de las tres:{' '}
          <code className="select-all font-semibold text-foreground">{accounts[0]!.password}</code>
        </p>
      </div>
      <ul className="space-y-2">
        {accounts.map(({ role, username, password }) => (
          <li key={username} className="flex items-center justify-between gap-3">
            <div className="min-w-0 leading-tight">
              <p className="text-sm font-medium">{ROLE_LABEL[role]}</p>
              <code className="break-all text-xs text-muted-foreground">{username}</code>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={disabled}
              aria-label={`Entrar como ${ROLE_LABEL[role]}`}
              onClick={() => onSelect({ username, password })}
            >
              Entrar
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
