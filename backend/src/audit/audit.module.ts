import { Global, Module } from '@nestjs/common';
import { AuditController } from './audit.controller';
import { AuditService } from './audit.service';
import { RetentionService } from './retention.service';

@Global()
@Module({ providers: [AuditService, RetentionService], controllers: [AuditController], exports: [AuditService, RetentionService] })
export class AuditModule {}
