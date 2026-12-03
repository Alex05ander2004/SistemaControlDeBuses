import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';

/** Configuración compartida entre main.ts y los tests e2e. */
export function configureApp(app: INestApplication, webOrigin: string, trustProxyHops = 0) {
  // Detrás de un proxy, sin esto todos los clientes comparten la IP y por tanto el límite.
  if (trustProxyHops > 0) {
    app.getHttpAdapter().getInstance().set('trust proxy', trustProxyHops);
  }
  app.use(helmet());
  // Todo es privado o cambia con cada petición: ni el navegador ni un proxy intermedio lo guardan.
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  // Solo para ajustar TRUST_PROXY_HOPS al desplegar: escribe IP en el registro, apagarlo después.
  if (process.env.TRUST_PROXY_DEBUG === 'true') {
    const logger = new Logger('Proxy');
    app.use('/auth/login', (req: Request, _res: Response, next: NextFunction) => {
      logger.log(`ip=${req.ip} x-forwarded-for=${String(req.headers['x-forwarded-for'])}`);
      next();
    });
  }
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
