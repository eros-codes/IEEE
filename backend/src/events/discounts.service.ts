import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { PageQuery } from '../common/dto/common.dto';
import { badRequest, notFound } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';
import type { DiscountDto } from './events.dto';
import { notOverWhere } from './series';

/** Discount codes (applied in RegistrationsService / EnrollmentsService through applyDiscount). */
@Injectable()
export class DiscountsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  list(q: PageQuery) {
    return this.prisma.discountCode.findMany({
      where: q.q ? { code: { contains: q.q.toUpperCase() } } : {},
      orderBy: { createdAt: 'desc' },
      include: { event: { select: { id: true, titleFa: true } } },
    });
  }

  /** What a code can be limited to: events that aren't over or cancelled, and published courses. */
  async targets() {
    const [events, courses] = await Promise.all([
      this.prisma.event.findMany({
        where: { AND: [{ status: { in: ['draft', 'published'] }, archivedAt: null }, notOverWhere()] },
        orderBy: { startsAt: 'asc' },
        select: { id: true, titleFa: true, startsAt: true, price: true, status: true },
      }),
      this.prisma.course.findMany({ where: { status: 'published' }, orderBy: { titleFa: 'asc' }, select: { id: true, titleFa: true, price: true } }),
    ]);
    return { events, courses };
  }

  private data(d: DiscountDto) {
    if (((d.percentOff ?? null) === null) === ((d.amountOff ?? null) === null)) throw badRequest('discount_kind', 'یا درصد تخفیف یا مبلغ تخفیف، فقط یکی');
    const scope = d.appliesTo ?? 'all';
    if (scope === 'one_event' && !d.eventId) throw badRequest('discount_scope', 'رویداد را انتخاب کنید');
    if (scope === 'one_course' && !d.courseId) throw badRequest('discount_scope', 'دوره را انتخاب کنید');
    if (d.validFrom && d.validUntil && d.validUntil <= d.validFrom) throw badRequest('discount_window', 'پایان اعتبار باید بعد از شروعش باشد');
    return {
      code: d.code,
      percentOff: d.percentOff ?? null,
      amountOff: d.amountOff ?? null,
      appliesTo: scope,
      eventId: scope === 'one_event' ? d.eventId! : null,
      courseId: scope === 'one_course' ? d.courseId! : null,
      membersOnly: d.membersOnly ?? false,
      maxUses: d.maxUses ?? null,
      validFrom: d.validFrom ?? null,
      validUntil: d.validUntil ?? null,
      isActive: d.isActive ?? true,
    };
  }

  async create(u: AuthUser, d: DiscountDto) {
    const r = await this.prisma.discountCode.create({ data: this.data(d) });
    await this.audit.log({ actorId: u.id, action: 'discount.create', entityType: 'discount_codes', entityId: r.id, details: { code: r.code } });
    return r;
  }

  /** A code that's been used keeps its code and value; only its window, cap and on/off can change. */
  async update(u: AuthUser, id: bigint, d: DiscountDto) {
    const cur = await this.prisma.discountCode.findUnique({ where: { id } });
    if (!cur) throw notFound();
    const data = this.data(d);
    if (cur.usedCount > 0 && (data.code !== cur.code || data.percentOff !== cur.percentOff || data.amountOff !== cur.amountOff))
      throw badRequest('discount_used', 'کدِ استفاده‌شده را فقط می‌شود غیرفعال کرد یا مهلت/سقفش را عوض کرد');
    if (data.maxUses !== null && data.maxUses < cur.usedCount) throw badRequest('discount_uses', `تاکنون ${cur.usedCount} بار استفاده شده است`);
    const r = await this.prisma.discountCode.update({ where: { id }, data });
    await this.audit.log({ actorId: u.id, action: 'discount.update', entityType: 'discount_codes', entityId: id });
    return r;
  }
}
