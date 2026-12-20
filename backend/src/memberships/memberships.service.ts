import { Injectable, type OnModuleInit } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { pageArgs, paged } from '../common/dto/common.dto';
import { badRequest, conflict, notFound } from '../common/errors';
import { toLatinDigits } from '../common/validators/iran';
import { Prisma } from '../generated/prisma/client';
import { SmsService } from '../notify/sms.service';
import type { AfterCommit } from '../common/after-commit';
import { PaymentsService } from '../payments/payments.service';
import { PrismaService } from '../prisma/prisma.service';
import { CardsService } from './cards.service';
import { ApplyDto, CardDto, MembershipQuery, MembershipTermsDto, RejectDto, ReviewDto } from './memberships.dto';

/** site_settings keys for the one-time fee (rials) and the charity's share of it. */
export const FEE_KEYS = { fee: 'membership.fee', percent: 'membership.charity_percent', charity: 'membership.charity_name' } as const;
type Tx = Prisma.TransactionClient;
/** Where people come back to after paying: the result page, with a link to their membership page. */
const PAGE = '/payments/result?back=/account/membership';
export const APPLICANT = {
  select: {
    id: true,
    firstNameFa: true,
    lastNameFa: true,
    phone: true,
    email: true,
    avatarUrl: true,
    userEducation: {
      select: { studentStatus: true, studentId: true, degreeLevel: true, universityName: true, faculty: { select: { nameFa: true } }, major: { select: { nameFa: true } } },
    },
  },
};

/**
 * Membership: signing up is free, membership has a one-time fee (an admin sets it; part of it buys the member's
 * RFID card and a share goes to a charity). pending → approved by an admin → awaiting_payment → paid → approved.
 * With no fee set, the approval alone makes the member. A refunded fee ends the membership (cancelled).
 */
@Injectable()
export class MembershipsService implements OnModuleInit {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private sms: SmsService,
    private payments: PaymentsService,
    private cards: CardsService,
  ) {}

  onModuleInit() {
    this.payments.register('membership', {
      // still waiting for this very payment (not refunded or paid another way meanwhile)
      canAccept: async (tx, paymentId) =>
        (await tx.membership.count({ where: { paymentId, status: 'awaiting_payment' } }))
          ? { ok: true }
          : { ok: false, reason: 'membership_changed', message: 'وضعیت عضویت عوض شده است؛ مبلغ به حساب شما برمی‌گردد' },
      onPaid: (tx, paymentId, after) => this.onPaid(tx, paymentId, after),
      onFailed: async () => ({ redirectPath: PAGE }),
      onRefunded: (tx, paymentId, actorId) => this.onRefunded(tx, paymentId, actorId),
    });
  }

  // ───────── the fee ─────────
  /** The fee (rials) and the charity's share, as set now. */
  async terms() {
    const rows = await this.prisma.siteSetting.findMany({ where: { settingKey: { in: Object.values(FEE_KEYS) } } });
    const v = (k: string) => rows.find((r) => r.settingKey === k)?.valueFa?.trim() ?? '';
    const fee = /^\d+$/.test(v(FEE_KEYS.fee)) ? BigInt(v(FEE_KEYS.fee)) : 0n;
    const pct = Number(v(FEE_KEYS.percent));
    return { fee, charityPercent: Number.isInteger(pct) && pct >= 0 && pct <= 100 ? pct : 0, charityName: v(FEE_KEYS.charity) || null };
  }

  async setTerms(me: AuthUser, d: MembershipTermsDto) {
    const fee = BigInt(d.fee);
    if (fee > 0n && fee < 10_000n) throw badRequest('fee_too_small', 'حداقل مبلغ قابل پرداخت در درگاه ۱٬۰۰۰ تومان است');
    const items = [
      [FEE_KEYS.fee, fee.toString()],
      [FEE_KEYS.percent, String(d.charityPercent)],
      [FEE_KEYS.charity, d.charityName?.trim() || null],
    ] as const;
    await this.prisma.$transaction(
      items.map(([key, value]) =>
        this.prisma.siteSetting.upsert({
          where: { settingKey: key },
          create: { settingKey: key, valueFa: value, updatedBy: me.id },
          update: { valueFa: value, updatedBy: me.id, updatedAt: new Date() },
        }),
      ),
    );
    await this.audit.log({ actorId: me.id, action: 'membership.terms', entityType: 'site_settings', details: { fee: fee.toString(), charityPercent: d.charityPercent } });
    return this.terms();
  }

  /**
   * The fees collected (members who paid and weren't refunded) and the charity's share of them, each at the percent
   * in force when that member was approved.
   */
  async report() {
    const rows = await this.prisma.membership.findMany({
      where: { status: 'approved', paidAt: { not: null }, payment: { status: 'paid' } },
      select: { fee: true, charityPercent: true },
    });
    let total = 0n;
    let charity = 0n;
    for (const r of rows) {
      total += r.fee ?? 0n;
      charity += ((r.fee ?? 0n) * BigInt(r.charityPercent ?? 0)) / 100n;
    }
    const cards = await this.prisma.membership.count({ where: { status: 'approved', cardIssuedAt: null } });
    return { paid: rows.length, total, charity, cardsToIssue: cards, ...(await this.terms()) };
  }

  // ───────── paying ─────────
  /** An approved request: pay the fee (the amount fixed at approval). */
  async pay(u: AuthUser) {
    const m = await this.prisma.membership.findUnique({ where: { userId: u.id } });
    if (!m || m.status !== 'awaiting_payment' || !m.fee) throw badRequest('nothing_to_pay', 'پرداختی برای عضویت لازم نیست');
    // a new try replaces one left at the bank
    if (m.paymentId)
      await this.prisma.payment.updateMany({ where: { id: m.paymentId, status: 'pending' }, data: { status: 'failed', failureReason: 'superseded by a new attempt' } });
    const p = await this.payments.start(u.id, m.fee, 'membership', 'حق عضویت IEEE دانشگاه تبریز');
    await this.prisma.membership.update({ where: { id: m.id }, data: { paymentId: p.paymentId } });
    return { payUrl: p.payUrl };
  }

  private async onPaid(tx: Tx, paymentId: bigint, after: AfterCommit) {
    const m = await tx.membership.findFirst({ where: { paymentId }, include: { user: { select: { phone: true, firstNameFa: true } } } });
    if (m && m.status === 'awaiting_payment') {
      await tx.membership.update({ where: { id: m.id }, data: { status: 'approved', paidAt: new Date() } });
      const { phone, firstNameFa } = m.user;
      after.add(() => this.sms.notify(phone, `${firstNameFa} گرامی، عضویت شما در IEEE دانشگاه تبریز فعال شد. کارت عضویت را در دفتر انجمن تحویل بگیرید.`));
    }
    return { redirectPath: PAGE };
  }

  /** The fee was refunded: the membership ends (they may apply again) and its RFID card stops being theirs. */
  private async onRefunded(tx: Tx, paymentId: bigint, actorId: bigint) {
    const m = await tx.membership.findFirst({ where: { paymentId } });
    if (!m || m.status !== 'approved') return;
    await tx.membership.update({ where: { id: m.id }, data: { status: 'cancelled', adminNote: 'حق عضویت بازگردانده شد', cardUid: null, cardIssuedAt: null } });
    // the printed card stops being valid too (its QR says so)
    await this.cards.revokeActive(tx, actorId, m.id, 'عضویت لغو شد (بازگشت حق عضویت)', false);
    await tx.auditLog.create({
      data: { actorId, action: 'membership.cancel', entityType: 'memberships', entityId: m.id, ...(m.cardUid ? { details: { cardUid: m.cardUid } } : {}) },
    });
  }

  // ───────── the card ─────────
  /** Hand out (or take back) the member's RFID card. */
  async setCard(me: AuthUser, id: bigint, d: CardDto) {
    const m = await this.prisma.membership.findUnique({ where: { id } });
    if (!m) throw notFound();
    if (d.uid && m.status !== 'approved') throw badRequest('not_member', 'کارت فقط به عضو فعال داده می‌شود');
    try {
      await this.prisma.membership.update({ where: { id }, data: { cardUid: d.uid ?? null, cardIssuedAt: d.uid ? (m.cardIssuedAt ?? new Date()) : null } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw conflict('card_taken', 'این کارت به عضو دیگری داده شده است');
      throw e;
    }
    await this.audit.log({
      actorId: me.id,
      action: d.uid ? 'membership.card' : 'membership.card_remove',
      entityType: 'memberships',
      entityId: id,
      details: d.uid ? { uid: d.uid } : undefined,
    });
    return this.one(id);
  }

  async mine(u: AuthUser) {
    const m = await this.prisma.membership.findUnique({
      where: { userId: u.id },
      select: {
        id: true,
        status: true,
        ieeeMemberNumber: true,
        applicantNote: true,
        interests: true,
        adminNote: true,
        reviewedAt: true,
        createdAt: true,
        termsAcceptedAt: true,
        fee: true,
        charityPercent: true,
        paidAt: true,
        cardIssuedAt: true,
        payment: { select: { id: true, status: true, refId: true } },
      },
    });
    if (!m) return null;
    // admin_note is shown to the applicant only when rejected (the reason)
    return { ...m, interests: m.interests ? m.interests.split(',') : [], adminNote: m.status === 'rejected' || m.status === 'cancelled' ? m.adminNote : null };
  }

  /**
   * Apply, or re-apply after a rejection. Needs the sign-up's education plus what only membership asks for: an
   * identity number (national code or foreign id), the birth date and the residence.
   */
  async apply(u: AuthUser, dto: ApplyDto) {
    const existing = await this.prisma.membership.findUnique({ where: { userId: u.id } });
    if (existing?.status === 'pending') throw conflict('already_pending', 'درخواست شما در حال بررسی است');
    if (existing?.status === 'approved') throw conflict('already_member', 'شما عضو هستید');
    if (existing?.status === 'awaiting_payment') throw conflict('awaiting_payment', 'درخواستتان تأیید شده است؛ برای فعال شدن، حق عضویت را بپردازید');
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: u.id },
      select: { profileCompletedAt: true, nationalCodeHash: true, foreignIdHash: true, birthDate: true, userResidence: { select: { id: true } } },
    });
    if (!user.profileCompletedAt) throw badRequest('profile_incomplete', 'ابتدا اطلاعات تحصیلی را تکمیل کنید');
    const missing = [...(user.nationalCodeHash || user.foreignIdHash ? [] : ['identity']), ...(user.birthDate ? [] : ['birthDate']), ...(user.userResidence ? [] : ['residence'])];
    if (missing.length) throw badRequest('membership_info_missing', 'برای عضویت، کد ملی (یا شمارهٔ اتباع)، تاریخ تولد و محل سکونت لازم است', { missing });
    const data = {
      status: 'pending',
      applicantNote: dto.applicantNote ?? null,
      interests: dto.interests?.map((s) => s.trim()).join(',') || null,
      ieeeMemberNumber: dto.ieeeMemberNumber ?? null,
      termsAcceptedAt: new Date(),
      adminNote: null,
      reviewedBy: null,
      reviewedAt: null,
      fee: null,
      charityPercent: null,
      paymentId: null,
      paidAt: null,
    };
    // a new membership starts at the first tier again (the old one's history stays)
    const restart = existing && existing.tier !== 'blue';
    const m = existing
      ? await this.prisma.membership.update({
          where: { id: existing.id },
          data: { ...data, createdAt: new Date(), ...(restart ? { tier: 'blue', tierChangedAt: new Date() } : {}) },
        })
      : await this.prisma.membership.create({ data: { userId: u.id, ...data } });
    if (restart)
      await this.prisma.membershipTierChange.create({
        data: { membershipId: m.id, fromTier: existing.tier, toTier: 'blue', source: 'system', reason: 'درخواست عضویت دوباره', actorId: u.id },
      });
    await this.audit.log({ actorId: u.id, action: existing ? 'membership.reapply' : 'membership.apply', entityType: 'memberships', entityId: m.id });
    return { id: m.id, status: m.status };
  }

  async list(q: MembershipQuery) {
    const where: Prisma.MembershipWhereInput = { status: q.status, tier: q.tier };
    if (q.q) where.user = { OR: [{ firstNameFa: { contains: q.q } }, { lastNameFa: { contains: q.q } }, { phone: { contains: toLatinDigits(q.q) } }] };
    const [items, total, counts] = await Promise.all([
      this.prisma.membership.findMany({
        where,
        orderBy: { createdAt: q.status === 'pending' ? 'asc' : 'desc' },
        ...pageArgs(q),
        include: { user: APPLICANT, reviewedBy2: { select: { id: true, firstNameFa: true, lastNameFa: true } } },
      }),
      this.prisma.membership.count({ where }),
      this.prisma.membership.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    return { ...paged(items, total, q), counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) };
  }

  async one(id: bigint) {
    const m = await this.prisma.membership.findUnique({ where: { id }, include: { user: APPLICANT, reviewedBy2: { select: { id: true, firstNameFa: true, lastNameFa: true } } } });
    if (!m) throw notFound();
    return m;
  }

  public async review(me: AuthUser, id: bigint, decision: 'approved' | 'rejected', note: string | null) {
    // with a fee, an approved request waits for its payment (the fee and the charity's percent are fixed now)
    const t = decision === 'approved' ? await this.terms() : null;
    const status = t && t.fee > 0n ? 'awaiting_payment' : decision;
    const r = await this.prisma.membership.updateMany({
      where: { id, status: 'pending' },
      data: { status, adminNote: note, reviewedBy: me.id, reviewedAt: new Date(), ...(t && t.fee > 0n ? { fee: t.fee, charityPercent: t.charityPercent } : {}) },
    });
    if (!r.count) {
      const m = await this.prisma.membership.findUnique({ where: { id }, select: { status: true } });
      if (!m) throw notFound();
      throw conflict('not_pending', 'این درخواست قبلاً بررسی شده است');
    }
    const m = await this.prisma.membership.findUniqueOrThrow({ where: { id }, include: { user: { select: { phone: true, firstNameFa: true } } } });
    // the education was reviewed with the request: from now on only an admin changes it (elections rely on it)
    if (decision === 'approved') await this.prisma.userEducation.updateMany({ where: { userId: m.userId, verifiedAt: null }, data: { verifiedAt: new Date() } });
    await this.audit.log({
      actorId: me.id,
      action: decision === 'approved' ? 'membership.approve' : 'membership.reject',
      entityType: 'memberships',
      entityId: id,
      details: note ? { note } : undefined,
    });
    await this.sms.notify(
      m.user.phone,
      status === 'approved'
        ? `${m.user.firstNameFa} گرامی، عضویت شما در IEEE دانشگاه تبریز تأیید شد. خوش آمدید!`
        : status === 'awaiting_payment'
          ? `${m.user.firstNameFa} گرامی، درخواست عضویت شما در IEEE دانشگاه تبریز تأیید شد. برای فعال شدن، حق عضویت را از پنل کاربری › عضویت بپردازید.`
          : `${m.user.firstNameFa} گرامی، درخواست عضویت شما تأیید نشد. دلیل را در پنل کاربری ببینید.`,
    );
    return { id, status };
  }

  approve(me: AuthUser, id: bigint, dto: ReviewDto) {
    return this.review(me, id, 'approved', dto.adminNote ?? null);
  }

  reject(me: AuthUser, id: bigint, dto: RejectDto) {
    return this.review(me, id, 'rejected', dto.adminNote);
  }
}
