import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsOptional, IsString, MaxLength } from 'class-validator';
import { RequirePermission } from '../common/decorators/auth.decorators';
import { BigIntField, PageQuery, pageArgs, paged } from '../common/dto/common.dto';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

class AuditQuery extends PageQuery {
  @IsOptional() @IsString() @MaxLength(40) entityType?: string;
  @IsOptional() @BigIntField() entityId?: bigint;
  @IsOptional() @BigIntField() actorId?: bigint;
  @IsOptional() @IsString() @MaxLength(60) action?: string;
  @IsOptional() @Type(() => Date) @IsDate() from?: Date;
  @IsOptional() @Type(() => Date) @IsDate() to?: Date;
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
      createdAt: q.from || q.to ? { gte: q.from, lt: q.to } : undefined,
    };
    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, ...pageArgs(q), include: { actor: { select: { id: true, firstNameFa: true, lastNameFa: true } } } }),
      this.prisma.auditLog.count({ where }),
    ]);
    return paged(items, total, q);
  }

  /** Who appears in the log (for the actor filter) and which kinds of records. */
  @Get('facets')
  @RequirePermission('settings.manage')
  async facets() {
    const [actors, types] = await Promise.all([
      this.prisma.$queryRaw<{ id: bigint; first_name_fa: string; last_name_fa: string; n: bigint }[]>`
        SELECT u.id, u.first_name_fa, u.last_name_fa, count(*) AS n FROM audit_logs a JOIN users u ON u.id = a.actor_id GROUP BY u.id ORDER BY n DESC LIMIT 100`,
      this.prisma.auditLog.groupBy({ by: ['entityType'], _count: { _all: true }, orderBy: { entityType: 'asc' } }),
    ]);
    return {
      actors: actors.map((a) => ({ id: a.id, name: `${a.first_name_fa} ${a.last_name_fa}`, count: Number(a.n) })),
      entityTypes: types.map((t) => ({ entityType: t.entityType, count: t._count._all })),
    };
  }
}
