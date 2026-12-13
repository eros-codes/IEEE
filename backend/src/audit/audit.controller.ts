import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../common/decorators/auth.decorators';
import { AuditQuery } from './audit.dto';
import { AuditService } from './audit.service';

@ApiTags('admin · audit')
@Controller('admin/audit-logs')
export class AuditController {
  constructor(private audit: AuditService) {}

  @Get()
  @RequirePermission('settings.manage')
  list(@Query() q: AuditQuery) {
    return this.audit.list(q);
  }

  /** Who appears in the log (for the actor filter) and which kinds of records. */
  @Get('facets')
  @RequirePermission('settings.manage')
  facets() {
    return this.audit.facets();
  }
}
