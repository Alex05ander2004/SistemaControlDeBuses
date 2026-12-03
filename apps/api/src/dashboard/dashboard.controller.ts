import { Controller, Get } from '@nestjs/common';
import { Roles } from '../common/decorators';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
@Roles('ADMIN')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  summary() {
    return this.dashboard.summary();
  }
}
