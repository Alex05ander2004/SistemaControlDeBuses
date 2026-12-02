import { LOGIN_WINDOW_MS, LoginAttempts, MAX_LOGIN_ATTEMPTS } from './login-attempts';

describe('LoginAttempts', () => {
  const exhaust = (attempts: LoginAttempts, key: string) => {
    for (let i = 0; i < MAX_LOGIN_ATTEMPTS; i += 1)
      expect(attempts.consume(key, 0)).toBe('allowed');
  };

  it('bloquea al pasar el límite y solo lo anuncia la primera vez', () => {
    const attempts = new LoginAttempts();
    exhaust(attempts, 'a');
    expect(attempts.consume('a', 0)).toBe('just-blocked');
    expect(attempts.consume('a', 0)).toBe('blocked');
    expect(attempts.consume('b', 0)).toBe('allowed');
  });

  it('libera al acabar la ventana o tras un acierto', () => {
    const attempts = new LoginAttempts();
    exhaust(attempts, 'a');
    expect(attempts.consume('a', LOGIN_WINDOW_MS)).toBe('allowed');
    exhaust(attempts, 'b');
    attempts.reset('b');
    expect(attempts.consume('b', 0)).toBe('allowed');
  });
});
