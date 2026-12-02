import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const INTERVAL_MS = 6 * 3_600_000;

/** Borra los refresh tokens caducados, que ya no sirven para nada: al arrancar y cada 6 horas. */
@Injectable()
export class TokenCleanup implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(TokenCleanup.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  async onApplicationBootstrap() {
    await this.run();
    this.timer = setInterval(() => void this.run(), INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /** Devuelve cuántos borró; un fallo se registra y no detiene la API. */
  async run(): Promise<number> {
    try {
      const { count } = await this.prisma.refreshToken.deleteMany({
        where: { expiresAt: { lt: new Date() } },
      });
      return count;
    } catch (error) {
      this.logger.warn(`No se pudieron limpiar los tokens caducados: ${String(error)}`);
      return 0;
    }
  }
}
