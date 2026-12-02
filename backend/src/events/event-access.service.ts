import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { forbidden, notFound } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Who may do what with one event:
 *  - manage: events.manage (all events), or events.manage_own + (created it | event_staff manager)
 *  - checkin: the above, or events.checkin (all events), or event_staff checkin for this event
 */
@Injectable()
export class EventAccess {
  constructor(private prisma: PrismaService) {}

  private has(u: AuthUser, p: string) {
    return u.isSuperAdmin || u.permissions.includes(p);
  }

  async canManage(u: AuthUser, eventId: bigint) {
    if (this.has(u, 'events.manage')) return true;
    if (!this.has(u, 'events.manage_own')) return false;
    const e = await this.prisma.event.findUnique({ where: { id: eventId }, select: { createdBy: true, eventStaffs: { where: { userId: u.id, staffRole: 'manager' }, select: { id: true } } } });
    return !!e && (e.createdBy === u.id || e.eventStaffs.length > 0);
  }

  async assertManage(u: AuthUser, eventId: bigint) {
    const exists = await this.prisma.event.findUnique({ where: { id: eventId }, select: { id: true } });
    if (!exists) throw notFound('event_not_found', 'رویداد پیدا نشد');
    if (!(await this.canManage(u, eventId))) throw forbidden();
  }

  async canCheckin(u: AuthUser, eventId: bigint) {
    if (this.has(u, 'events.checkin') || (await this.canManage(u, eventId))) return true;
    const s = await this.prisma.eventStaff.findUnique({ where: { eventId_userId: { eventId, userId: u.id } } });
    return !!s;
  }

  /** Filter for "events I can manage" lists. */
  manageableWhere(u: AuthUser) {
    if (this.has(u, 'events.manage')) return {};
    if (!this.has(u, 'events.manage_own')) return { id: -1n };
    return { OR: [{ createdBy: u.id }, { eventStaffs: { some: { userId: u.id, staffRole: 'manager' } } }] };
  }
}
