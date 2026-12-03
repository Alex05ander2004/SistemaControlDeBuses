import { z } from 'zod';

// Sin esto Zod prueba `new Function`, que la política de seguridad de contenido publicada bloquea.
z.config({ jitless: true });
