import { weakPasswordReason } from './password-policy';

describe('weakPasswordReason', () => {
  it.each([
    'Password123!',
    '1234567890',
    'aaaaaaaaaa',
    'qwertyuiop',
    'Contraseña2026',
    '!!Airova2026',
    'abcdefghij',
  ])('rechaza %s', (password) => {
    expect(weakPasswordReason(password, 'mperez')).toMatch(/demasiado común/);
  });

  it('rechaza la que contiene el usuario', () => {
    expect(weakPasswordReason('MPerez-2026-x', 'mperez')).toMatch(/nombre de usuario/);
  });

  it.each(['Clave-de-prueba-123', 'cafe-con-leche-77', 'T7#kq9!vLm2p'])('acepta %s', (password) => {
    expect(weakPasswordReason(password, 'mperez')).toBeNull();
  });
});
