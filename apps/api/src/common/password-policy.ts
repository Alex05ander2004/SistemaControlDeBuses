/** Palabras que, solas o seguidas de números y signos, forman contraseñas fáciles de adivinar. */
const COMMON_WORDS = new Set([
  'abc',
  'admin',
  'administrador',
  'airova',
  'bienvenido',
  'bus',
  'buses',
  'clave',
  'colaborador',
  'conductor',
  'contrasena',
  'contraseña',
  'iloveyou',
  'micontraseña',
  'micontrasena',
  'pass',
  'password',
  'peru',
  'qwerty',
  'qwertyuiop',
  'secret',
  'usuario',
  'welcome',
]);

const SEQUENCES = ['01234567890123456789', '98765432109876543210', 'abcdefghijklmnopqrstuvwxyz'];
const KEY_ROWS = ['qwertyuiopasdfghjklzxcvbnm', '1qaz2wsx3edc4rfv5tgb'];

/** Devuelve el motivo por el que la contraseña es demasiado débil, o `null` si vale. */
export function weakPasswordReason(password: string, username: string): string | null {
  const value = password.toLowerCase();
  const user = username.trim().toLowerCase();
  if (user.length >= 3 && value.includes(user)) {
    return 'La contraseña no puede contener el nombre de usuario';
  }
  // Quita lo que se suele añadir alrededor: "Password123!" cuenta como "password".
  const word = value.replace(/^[^a-zñ]+|[^a-zñ]+$/g, '');
  const common =
    new Set(value).size <= 3 ||
    COMMON_WORDS.has(word) ||
    [...SEQUENCES, ...KEY_ROWS].some((sequence) => sequence.includes(value));
  return common ? 'La contraseña es demasiado común: elige una menos predecible' : null;
}
