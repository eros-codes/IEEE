import { Body, Controller, Get, HttpCode, Logger, Param, Post, Put, Query } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsDate, IsIn, IsOptional, IsString, Length, Matches } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, RequirePermission } from '../common/decorators/auth.decorators';
import { BigIntField, PageQuery, pageArgs, paged, toBigInt } from '../common/dto/common.dto';
import { OptText, Text } from '../common/dto/fields';
import { PiiService } from '../common/pii.service';
import { badRequest, conflict, forbidden, notFound } from '../common/errors';
import { ParseBigIntPipe } from '../common/pipes';
import { toLatinDigits } from '../common/validators/iran';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** شبا: IR + 24 digits, ISO 13616 mod-97 check. */
export function isValidIban(iban: string) {
  const s = iban.replace(/\s/g, '').toUpperCase();
  if (!/^IR\d{24}$/.test(s)) return false;
  const moved = s.slice(4) + s.slice(0, 4);
  const digits = moved.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let r = 0;
  for (const d of digits) r = (r * 10 + Number(d)) % 97;
  return r === 1;
}

class PayoutInfoDto {
  @ApiProperty({ example: 'IR062960000000100324200001' })
  @Transform(({ value }) =>
    typeof value === 'string'
      ? toLatinDigits(value)
          .replace(/[\s-]/g, '')
          .toUpperCase()
          .replace(/^(\d{24})$/, 'IR$1')
      : value,
  )
  @Matches(/^IR\d{24}$/, { message: 'شمارهٔ شبا: IR و ۲۴ رقم' })
  iban: string;
  @ApiProperty() @Text(3, 200) holderName: string;
}
class EarningsQuery extends PageQuery {
  @IsOptional() @BigIntField() speakerId?: bigint;
  @IsOptional() @BigIntField() payoutId?: bigint;
  @IsOptional() @IsIn(['pending', 'available', 'paid', 'reversed']) status?: string;
}
class PayoutsQuery extends PageQuery {
  @IsOptional() @BigIntField() speakerId?: bigint;
  @IsOptional() @IsIn(['draft', 'paid', 'cancelled']) status?: string;
}
class CreatePayoutDto {
  @ApiProperty({ type: String }) @BigIntField() speakerId: bigint;
  @ApiPropertyOptional({ type: [String], description: 'specific earnings; empty = everything available' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5000)
  @IsString({ each: true })
  earningIds?: string[];
  @ApiPropertyOptional({ type: String, format: 'date' }) @IsOptional() @Type(() => Date) @IsDate() periodFrom?: Date;
  @ApiPropertyOptional({ type: String, format: 'date' }) @IsOptional() @Type(() => Date) @IsDate() periodTo?: Date;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) note?: string | null;
}
class PaidDto {
  @ApiProperty({ description: 'bank transfer tracking number' }) @Length(3, 100) bankReference: string;
}

const maskIban = (v: string | null) => (v ? `IR** **** **** **** **** ${v.slice(-4)}` : null);

@ApiTags('instructor earnings & payouts')
@Controller()
export class EarningsController {
  private readonly log = new Logger('Earnings');
  constructor(
    private prisma: PrismaService,
    private pii: PiiService,
    private audit: AuditService,
  ) {}

  /** pending earnings past their refund window become available (runs before every read). */
  private refresh() {
    return this.prisma.instructorEarning.updateMany({ where: { status: 'pending', availableAt: { lte: new Date() } }, data: { status: 'available' } });
  }
  /** One unreadable IBAN (wrong PII_KEY, damaged row) must not take the whole finance list down. */
  private maskedIban(speakerId: bigint, stored: string | null) {
    try {
      return maskIban(this.pii.decrypt('payout_iban', stored));
    } catch (e) {
      this.log.error(`speaker ${speakerId}: IBAN can't be decrypted (${(e as Error).message})`);
      return '؟ (قابل خواندن نیست)';
    }
  }
  private async mySpeaker(u: AuthUser) {
    const s = await this.prisma.speaker.findFirst({ where: { userId: u.id } });
    if (!s) throw forbidden('no_speaker_profile', 'پروفایل مدرس ندارید');
    return s;
  }
  private async totals(where: Prisma.InstructorEarningWhereInput) {
    const g = await this.prisma.instructorEarning.groupBy({ by: ['status'], where, _sum: { amount: true }, _count: { _all: true } });
    return Object.fromEntries(
      ['pending', 'available', 'paid', 'reversed'].map((s) => [
        s,
        { amount: g.find((x) => x.status === s)?._sum.amount ?? 0n, count: g.find((x) => x.status === s)?._count._all ?? 0 },
      ]),
    );
  }

  // ───────── instructor ─────────
  @RequirePermission('earnings.view_own') @Get('me/earnings') async mine(@CurrentUser() u: AuthUser, @Query() q: PageQuery) {
    const sp = await this.mySpeaker(u);
    await this.refresh();
    const where = { speakerId: sp.id };
    const [items, total, totals, payouts] = await Promise.all([
      this.prisma.instructorEarning.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...pageArgs(q),
        select: {
          id: true,
          saleAmount: true,
          sharePercent: true,
          amount: true,
          status: true,
          availableAt: true,
          createdAt: true,
          course: { select: { slug: true, titleFa: true } },
        },
      }),
      this.prisma.instructorEarning.count({ where }),
      this.totals(where),
      this.prisma.instructorPayout.findMany({
        where: { speakerId: sp.id, status: { not: 'cancelled' } },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: { id: true, amount: true, status: true, bankReference: true, paidAt: true, periodFrom: true, periodTo: true },
      }),
    ]);
    // for the monthly chart (grouped by Persian month in the browser) and «my share of each course»
    const since = new Date(Date.now() - 200 * 86_400_000);
    const [recent, shares] = await Promise.all([
      this.prisma.instructorEarning.findMany({
        where: { ...where, createdAt: { gte: since }, status: { not: 'reversed' } },
        orderBy: { createdAt: 'asc' },
        select: { amount: true, createdAt: true },
      }),
      this.prisma.courseInstructor.findMany({
        where: { speakerId: sp.id },
        orderBy: { course: { titleFa: 'asc' } },
        select: { revenueSharePercent: true, course: { select: { slug: true, titleFa: true, status: true } } },
      }),
    ]);
    return { ...paged(items, total, q), totals, payouts, recent, shares: shares.map((s) => ({ course: s.course, sharePercent: s.revenueSharePercent ?? 0 })) };
  }

  @RequirePermission('earnings.view_own') @Get('me/payout-info') async info(@CurrentUser() u: AuthUser) {
    const sp = await this.mySpeaker(u);
    return { iban: maskIban(this.pii.decrypt('payout_iban', sp.payoutIbanEncrypted)), holderName: sp.payoutHolderName };
  }

  @RequirePermission('earnings.view_own') @Put('me/payout-info') async setInfo(@CurrentUser() u: AuthUser, @Body() d: PayoutInfoDto) {
    if (!isValidIban(d.iban)) throw badRequest('bad_iban', 'شمارهٔ شبا معتبر نیست');
    const sp = await this.mySpeaker(u);
    await this.prisma.speaker.update({ where: { id: sp.id }, data: { payoutIbanEncrypted: this.pii.encrypt('payout_iban', d.iban), payoutHolderName: d.holderName } });
    await this.audit.log({ actorId: u.id, action: 'payout_info.update', entityType: 'speakers', entityId: sp.id });
    return { iban: maskIban(d.iban), holderName: d.holderName };
  }

  // ───────── finance ─────────
  @RequirePermission('payouts.manage') @Get('admin/earnings') async earnings(@Query() q: EarningsQuery) {
    await this.refresh();
    const where: Prisma.InstructorEarningWhereInput = { speakerId: q.speakerId, status: q.status, payoutId: q.payoutId };
    const [items, total, totals] = await Promise.all([
      this.prisma.instructorEarning.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...pageArgs(q),
        include: { speaker: { select: { id: true, fullNameFa: true } }, course: { select: { titleFa: true } } },
      }),
      this.prisma.instructorEarning.count({ where }),
      this.totals(where),
    ]);
    return { ...paged(items, total, q), totals };
  }

  /** Per instructor: what can be paid now, and where to. Reading the full IBAN is audit-logged. */
  @RequirePermission('payouts.manage') @Get('admin/instructors/balances') async balances() {
    await this.refresh();
    const g = await this.prisma.instructorEarning.groupBy({ by: ['speakerId', 'status'], _sum: { amount: true } });
    const ids = [...new Set(g.map((x) => x.speakerId))];
    const [sps, last, drafts] = await Promise.all([
      this.prisma.speaker.findMany({
        where: { id: { in: ids } },
        orderBy: { fullNameFa: 'asc' },
        select: { id: true, fullNameFa: true, photoUrl: true, payoutHolderName: true, payoutIbanEncrypted: true, _count: { select: { courseInstructors: true } } },
      }),
      this.prisma.instructorPayout.groupBy({ by: ['speakerId'], where: { speakerId: { in: ids }, status: 'paid' }, _max: { paidAt: true } }),
      this.prisma.instructorPayout.groupBy({ by: ['speakerId'], where: { speakerId: { in: ids }, status: 'draft' }, _count: { _all: true } }),
    ]);
    return sps.map((s) => ({
      speakerId: s.id,
      fullNameFa: s.fullNameFa,
      photoUrl: s.photoUrl,
      courses: s._count.courseInstructors,
      holderName: s.payoutHolderName,
      iban: this.maskedIban(s.id, s.payoutIbanEncrypted),
      lastPaidAt: last.find((x) => x.speakerId === s.id)?._max.paidAt ?? null,
      drafts: drafts.find((x) => x.speakerId === s.id)?._count._all ?? 0,
      ...Object.fromEntries(['pending', 'available', 'paid', 'reversed'].map((st) => [st, g.find((x) => x.speakerId === s.id && x.status === st)?._sum.amount ?? 0n])),
    }));
  }

  @RequirePermission('payouts.manage') @Get('admin/instructors/:id/payout-info') async fullInfo(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    const s = await this.prisma.speaker.findUnique({ where: { id }, select: { payoutIbanEncrypted: true, payoutHolderName: true } });
    if (!s) throw notFound();
    await this.audit.log({ actorId: u.id, action: 'payout_info.view', entityType: 'speakers', entityId: id });
    return { iban: this.pii.decrypt('payout_iban', s.payoutIbanEncrypted), holderName: s.payoutHolderName };
  }

  @RequirePermission('payouts.manage') @Get('admin/payouts') async payouts(@Query() q: PayoutsQuery) {
    const where = { speakerId: q.speakerId, status: q.status };
    const [items, total] = await Promise.all([
      this.prisma.instructorPayout.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...pageArgs(q),
        include: { speaker: { select: { id: true, fullNameFa: true } }, _count: { select: { instructorEarnings: true } } },
      }),
      this.prisma.instructorPayout.count({ where }),
    ]);
    return paged(items, total, q);
  }

  /** Draft payout from available earnings (all of them, or the sales listed). Open clawbacks (refunds after an
   *  earlier payout) are always netted in, so a debt can't be skipped by picking rows. */
  @RequirePermission('payouts.manage') @Post('admin/payouts') async create(@CurrentUser() u: AuthUser, @Body() d: CreatePayoutDto) {
    await this.refresh();
    const sp = await this.prisma.speaker.findUnique({ where: { id: d.speakerId } });
    if (!sp) throw notFound();
    if (!sp.payoutIbanEncrypted) throw badRequest('no_iban', 'مدرس هنوز شمارهٔ شبا ثبت نکرده');
    const ids = d.earningIds?.map((x) => toBigInt(x, 'earningIds'));
    const p = await this.prisma.$transaction(async (tx) => {
      // one payout of an instructor at a time: a double click or two admins at once wait here, and the second
      // finds nothing left to take (instead of both drafts holding the same sales → paid twice)
      await tx.$queryRaw`SELECT id FROM speakers WHERE id = ${d.speakerId} FOR UPDATE`;
      const sales = await tx.instructorEarning.findMany({
        where: { speakerId: d.speakerId, kind: 'sale', status: 'available', payoutId: null, ...(ids ? { id: { in: ids } } : {}) },
      });
      if (ids && sales.length !== ids.length) throw badRequest('bad_earnings', 'بعضی موارد قابل پرداخت نیستند (پرداخت‌شده، برگشتی یا هنوز در مهلت بازگشت)');
      if (!sales.length) throw badRequest('nothing_available', 'مبلغ قابل پرداختی نیست');
      const clawbacks = await tx.instructorEarning.findMany({ where: { speakerId: d.speakerId, kind: 'clawback', status: 'available', payoutId: null } });
      const rows = [...sales, ...clawbacks];
      const amount = rows.reduce((s, r) => s + r.amount, 0n);
      if (amount <= 0n) throw badRequest('clawback_exceeds', 'بدهی بازگشت وجه این مدرس از مبلغ قابل پرداخت بیشتر است؛ منتظر فروش بعدی بمانید');
      const payout = await tx.instructorPayout.create({
        data: { speakerId: d.speakerId, amount, periodFrom: d.periodFrom ?? null, periodTo: d.periodTo ?? null, note: d.note ?? null, createdBy: u.id },
      });
      // take only lines that are still free and still in the state we priced: anything else means a change
      // in between, and the whole draft is rolled back rather than built on a different set of lines
      const taken = await tx.instructorEarning.updateMany({ where: { id: { in: rows.map((r) => r.id) }, payoutId: null, status: 'available' }, data: { payoutId: payout.id } });
      if (taken.count !== rows.length) throw conflict('earnings_changed', 'فهرست مبالغ همین الان تغییر کرد؛ دوباره امتحان کنید');
      return payout;
    });
    await this.audit.log({ actorId: u.id, action: 'payout.create', entityType: 'instructor_payouts', entityId: p.id, details: { amount: p.amount.toString() } });
    return p;
  }

  /**
   * After the bank transfer: record its tracking number. The amount is the one shown on the draft — the sum that
   * was transferred — and never changes here. A sale refunded while it sat on the draft was still paid to the
   * instructor, so it becomes a clawback (netted against the next payout) instead of silently leaving the payout.
   */
  @RequirePermission('payouts.manage') @Post('admin/payouts/:id/paid') @HttpCode(200) async paid(
    @CurrentUser() u: AuthUser,
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() d: PaidDto,
  ) {
    const clawbacks = await this.prisma.$transaction(async (tx) => {
      // draft → paid exactly once; "paid" and "cancel" racing each other: only the first one wins
      const moved = await tx.instructorPayout.updateMany({
        where: { id, status: 'draft' },
        data: { status: 'paid', bankReference: d.bankReference, paidBy: u.id, paidAt: new Date() },
      });
      if (moved.count !== 1) {
        if (!(await tx.instructorPayout.findUnique({ where: { id }, select: { id: true } }))) throw notFound();
        throw badRequest('bad_status', 'این تسویه پیش‌نویس نیست');
      }
      await tx.instructorEarning.updateMany({ where: { payoutId: id, status: 'available' }, data: { status: 'paid' } });
      const reversed = await tx.instructorEarning.findMany({ where: { payoutId: id, kind: 'sale', status: 'reversed' } });
      for (const x of reversed) {
        await tx.instructorEarning.upsert({
          where: { enrollmentId_speakerId_kind: { enrollmentId: x.enrollmentId, speakerId: x.speakerId, kind: 'clawback' } },
          create: {
            speakerId: x.speakerId,
            courseId: x.courseId,
            enrollmentId: x.enrollmentId,
            paymentId: x.paymentId,
            kind: 'clawback',
            saleAmount: x.saleAmount,
            sharePercent: x.sharePercent,
            amount: -x.amount,
            status: 'available',
            availableAt: new Date(),
          },
          update: {},
        });
      }
      return reversed.length;
    });
    await this.audit.log({
      actorId: u.id,
      action: 'payout.paid',
      entityType: 'instructor_payouts',
      entityId: id,
      details: { bankReference: d.bankReference, refundedOnDraft: clawbacks },
    });
    return this.prisma.instructorPayout.findUniqueOrThrow({ where: { id } });
  }

  @RequirePermission('payouts.manage') @Post('admin/payouts/:id/cancel') @HttpCode(200) async cancel(@CurrentUser() u: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.instructorPayout.updateMany({ where: { id, status: 'draft' }, data: { status: 'cancelled' } });
      if (moved.count !== 1) {
        if (!(await tx.instructorPayout.findUnique({ where: { id }, select: { id: true } }))) throw notFound();
        throw badRequest('bad_status', 'فقط تسویهٔ پیش‌نویس لغو می‌شود');
      }
      await tx.instructorEarning.updateMany({ where: { payoutId: id }, data: { payoutId: null } });
    });
    await this.audit.log({ actorId: u.id, action: 'payout.cancel', entityType: 'instructor_payouts', entityId: id });
    return { ok: true };
  }
}
