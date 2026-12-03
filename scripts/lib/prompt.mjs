// Preguntas por terminal sin mostrar lo escrito: ni en pantalla ni en el historial.
import readline from 'node:readline';

export function stop(message) {
  console.error(`No se hizo nada: ${message}`);
  process.exit(1);
}

export function openHiddenPrompt() {
  const input = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: Boolean(process.stdin.isTTY),
  });
  input._writeToOutput = () => {};
  const lines = input[Symbol.asyncIterator]();
  return {
    async ask(question) {
      process.stdout.write(`${question} (no se muestra): `);
      const { value = '' } = await lines.next();
      process.stdout.write('\n');
      return value.trim();
    },
    close: () => input.close(),
  };
}

/** Lee una cadena de PostgreSQL sin repetirla en ningún mensaje. */
export async function askDatabaseUrl(prompt) {
  const text = await prompt.ask('Pega la cadena de conexión de Neon y pulsa Enter');
  let url;
  try {
    url = new URL(text);
  } catch {
    // Se informa abajo, sin repetir lo escrito.
  }
  if (!url || !/^postgres(ql)?:$/.test(url.protocol) || !url.hostname) {
    stop('eso no es una cadena de conexión de PostgreSQL.');
  }
  if (url.hostname.includes('-pooler')) {
    stop('copia la cadena con "Connection pooling" desactivado.');
  }
  return url;
}
