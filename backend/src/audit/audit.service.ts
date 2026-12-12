import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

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
}
