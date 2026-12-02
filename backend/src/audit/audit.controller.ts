import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { RequirePermission } from '../common/decorators/auth.decorators';
import { BigIntField, PageQuery, pageArgs, paged } from '../common/dto/common.dto';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

class AuditQuery extends PageQuery {
  @IsOptional() @IsString() @MaxLength(40) entityType?: string;
  @IsOptional() @BigIntField() entityId?: bigint;
  @IsOptional() @BigIntField() actorId?: bigint;
  @IsOptional() @IsString() @MaxLength(60) action?: string;
}

@ApiTags('admin · audit')
@Controller('admin/audit-logs')
export class AuditController {
  constructor(private prisma: PrismaService) {}

  @Get()
  @RequirePermission('settings.manage')
  async list(@Query() q: AuditQuery) {
    const where: Prisma.AuditLogWhereInput = {
      entityType: q.entityType,
      entityId: q.entityId,
      actorId: q.actorId,
      action: q.action ? { startsWith: q.action } : undefined,
    };
    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, ...pageArgs(q), include: { actor: { select: { id: true, firstNameFa: true, lastNameFa: true } } } }),
      this.prisma.auditLog.count({ where }),
    ]);
    return paged(items, total, q);
  }
}
