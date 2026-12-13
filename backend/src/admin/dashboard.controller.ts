import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, RequireAnyPermission } from '../common/decorators/auth.decorators';
import { ADMIN_PERMISSIONS, DashboardService } from './dashboard.service';

/**
 * The admin home: counts, the last year of registrations (per day — the panel groups them into Persian months),
 * what is waiting for a decision, upcoming events and the latest actions. Each block is there only for someone
 * whose permissions cover it, so one endpoint serves every admin role.
 */
@ApiTags('admin · dashboard')
@Controller('admin')
export class DashboardController {
  constructor(private dashboardService: DashboardService) {}

  /** The sidebar's counters, polled every minute: cheap counts only. */
  @Get('badges')
  @RequireAnyPermission(...ADMIN_PERMISSIONS)
  badges(@CurrentUser() u: AuthUser) {
    return this.dashboardService.badges(u);
  }

  @Get('dashboard')
  @RequireAnyPermission(...ADMIN_PERMISSIONS)
  dashboard(@CurrentUser() u: AuthUser) {
    return this.dashboardService.dashboard(u);
  }
}
