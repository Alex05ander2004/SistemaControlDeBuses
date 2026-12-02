import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

/** Configuración compartida entre main.ts y los tests e2e. */
export function configureApp(app: INestApplication, webOrigin: string, trustProxyHops = 0) {
  // Detrás de un proxy, sin esto todos los clientes comparten la IP y por tanto el límite.
  if (trustProxyHops > 0) {
    app.getHttpAdapter().getInstance().set('trust proxy', trustProxyHops);
  }
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: webOrigin,
    credentials: true,
    // Sin esto el navegador no deja leer el nombre del archivo de las descargas (CSV).
    exposedHeaders: ['Content-Disposition'],
  });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  return app;
}
