import { Injectable, Logger } from '@nestjs/common';
import { pageArgs, paged } from '../common/dto/common.dto';
import { withDetails } from '../common/details';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditQuery } from './audit.dto';

export interface AuditEntry {
  actorId?: bigint | null;
  action: string; // e.g. membership.approve
  entityType: string; // table name
  entityId?: bigint | null;
  details?: Record<string, unknown>;
  ip?: string | null;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger('Audit');
  constructor(private prisma: PrismaService) {}

  /** Pass `tx` to write the log in the same transaction as the change. */
  async log(e: AuditEntry, tx: Prisma.TransactionClient = this.prisma) {
    try {
      await tx.auditLog.create({
        data: {
          actorId: e.actorId ?? null,
          action: e.action,
          entityType: e.entityType,
          entityId: e.entityId ?? null,
          details: (e.details as Prisma.InputJsonValue) ?? undefined,
          ip: e.ip?.slice(0, 45) ?? null,
        },
      });
    } catch (err) {
      if (tx !== this.prisma) throw err;
      this.logger.error(`audit write failed: ${(err as Error).message}`);
    }
  }

  async list(q: AuditQuery) {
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
    return paged(items.map(withDetails), total, q);
  }

  /** Who appears in the log (for the actor filter) and which kinds of records. */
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
