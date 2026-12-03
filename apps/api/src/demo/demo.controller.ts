import { Controller, Get } from '@nestjs/common';
import { Public } from '../common/decorators';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from './demo.accounts';
import { DemoService } from './demo.service';

/** Lo que el login muestra para probar la aplicación. Vacío si la demostración está apagada. */
@Controller('auth/demo')
export class DemoController {
  constructor(private readonly demo: DemoService) {}

  @Public()
  @Get()
  accounts() {
    return {
      accounts: this.demo.enabled
        ? DEMO_ACCOUNTS.map(({ role, username }) => ({ role, username, password: DEMO_PASSWORD }))
        : [],
    };
  }
}
