import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { badRequest, conflict, notFound } from '../common/errors';
import { MIN_PAYMENT_RIALS } from '../payments/payments.service';
import { PrismaService } from '../prisma/prisma.service';
import type { TierDiscountsDto } from './memberships.dto';

/** Activity tiers, lowest first. A new member starts blue. */
export const TIERS = ['blue', 'silver', 'gold'] as const;
export type Tier = (typeof TIERS)[number];
/** What a discount is for: a tier, or being a graduate member (master's or PhD). */
export type TierKind = Tier | 'graduate';
export const TIER_KINDS: TierKind[] = [...TIERS, 'graduate'];
/** site_settings keys: the percent off for each tier and for graduates. */
export const TIER_DISCOUNT_KEY = (k: TierKind) => `membership.tier_discount.${k}`;
/** Tier-discounted amounts are rounded down to a whole 1,000 toman. */
const ROUND = 10_000n;

export interface Standing {
  /** an approved member (only members have a tier and its discounts) */
  isMember: boolean;
  tier: Tier | null;
  /** master's or PhD in the education fixed at approval */
  graduate: boolean;
  /** the larger of the two discounts this member has (tier or graduate); null: none */
  best: { kind: TierKind; percent: number } | null;
}

/** A price with the tier discount: the base (member price, if any), then the tier's percent off it. */
export interface Priced {
  base: bigint;
  tierOff: bigint;
  memberTier: TierKind | null;
}

/** Graduate members: master's or PhD in their education (fixed when the membership was approved). */
const isGraduate = (degreeLevel: string | null | undefined) => degreeLevel === 'master' || degreeLevel === 'phd';

/**
 * Member tiers and what they're worth. An admin moves a member between tiers with a reason (kept as history); each
 * tier, and being a graduate, has a percent off courses and events, taken off the member price. A member with both
 * gets the larger one. Later, points from tasks will change the tier through the same path (source 'points').
 */
@Injectable()
export class TiersService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  // ───────── the discounts ─────────
  /** Percent off for each tier and for graduates (0 when not set). */
  async discounts(): Promise<Record<TierKind, number>> {
    const rows = await this.prisma.siteSetting.findMany({ where: { settingKey: { in: TIER_KINDS.map(TIER_DISCOUNT_KEY) } } });
    const pct = (k: TierKind) => {
      const n = Number(rows.find((r) => r.settingKey === TIER_DISCOUNT_KEY(k))?.valueFa);
      return Number.isInteger(n) && n >= 0 && n <= 100 ? n : 0;
    };
    return { blue: pct('blue'), silver: pct('silver'), gold: pct('gold'), graduate: pct('graduate') };
  }

  async setDiscounts(me: AuthUser, d: TierDiscountsDto) {
    await this.prisma.$transaction(
      TIER_KINDS.map((k) =>
        this.prisma.siteSetting.upsert({
          where: { settingKey: TIER_DISCOUNT_KEY(k) },
          create: { settingKey: TIER_DISCOUNT_KEY(k), valueFa: String(d[k]), updatedBy: me.id },
          update: { valueFa: String(d[k]), updatedBy: me.id, updatedAt: new Date() },
        }),
      ),
    );
    await this.audit.log({ actorId: me.id, action: 'membership.tier_discounts', entityType: 'site_settings', details: { ...d } });
    return this.discounts();
  }

  // ───────── a member's standing and prices ─────────
  /** Is this user a member, which tier, a graduate, and the discount that applies. */
  async standing(userId: bigint): Promise<Standing> {
    const m = await this.prisma.membership.findUnique({
      where: { userId },
      select: { status: true, tier: true, user: { select: { userEducation: { select: { degreeLevel: true, verifiedAt: true } } } } },
    });
    if (m?.status !== 'approved') return { isMember: false, tier: null, graduate: false, best: null };
    const edu = m.user.userEducation;
    const graduate = !!edu?.verifiedAt && isGraduate(edu.degreeLevel);
    const tier = m.tier as Tier;
    const pct = await this.discounts();
    const options: { kind: TierKind; percent: number }[] = [{ kind: tier, percent: pct[tier] }];
    if (graduate) options.push({ kind: 'graduate', percent: pct.graduate });
    // the larger discount; on a tie the tier (it's what the card shows)
    const best = options.reduce((a, b) => (b.percent > a.percent ? b : a));
    return { isMember: true, tier, graduate, best: best.percent > 0 ? best : null };
  }

  /**
   * The price before any discount code: the member price for members (if the item has one), then the member's
   * tier percent off it, rounded down to a whole 1,000 toman (never below the gateway's minimum; free stays free).
   */
  price(item: { price: bigint; memberPrice: bigint | null; tierDiscount: boolean }, s: Standing): Priced {
    const base = s.isMember && item.memberPrice !== null ? item.memberPrice : item.price;
    if (!s.best || !item.tierDiscount || base <= 0n) return { base, tierOff: 0n, memberTier: null };
    let amount = base - (base * BigInt(s.best.percent)) / 100n;
    amount -= amount % ROUND;
    if (amount > 0n && amount < MIN_PAYMENT_RIALS) amount = MIN_PAYMENT_RIALS;
    if (amount >= base) return { base, tierOff: 0n, memberTier: null };
    return { base: amount, tierOff: base - amount, memberTier: s.best.kind };
  }

  // ───────── moving a member between tiers ─────────
  async setTier(me: AuthUser, membershipId: bigint, tier: Tier, reason: string) {
    const m = await this.prisma.membership.findUnique({ where: { id: membershipId }, select: { id: true, status: true, tier: true } });
    if (!m) throw notFound();
    if (m.status !== 'approved') throw badRequest('not_member', 'سطح فقط برای عضو فعال تعیین می‌شود');
    if (m.tier === tier) throw conflict('same_tier', 'عضو هم‌اکنون در این سطح است');
    await this.prisma.$transaction(async (tx) => {
      // only if no one changed it meanwhile (the history must chain from → to)
      const r = await tx.membership.updateMany({ where: { id: m.id, tier: m.tier }, data: { tier, tierChangedAt: new Date() } });
      if (!r.count) throw conflict('tier_changed', 'سطح این عضو هم‌اکنون تغییر کرد؛ صفحه را تازه کنید');
      await tx.membershipTierChange.create({ data: { membershipId: m.id, fromTier: m.tier, toTier: tier, source: 'admin', reason, actorId: me.id } });
    });
    await this.audit.log({ actorId: me.id, action: 'membership.tier', entityType: 'memberships', entityId: m.id, details: { from: m.tier, to: tier, reason } });
    return this.history(m.id);
  }

  /** The member's tier now and how it got there, newest first. */
  async history(membershipId: bigint) {
    const m = await this.prisma.membership.findUnique({
      where: { id: membershipId },
      select: {
        tier: true,
        tierChangedAt: true,
        tierChanges: {
          orderBy: { createdAt: 'desc' },
          take: 50,
          select: { id: true, fromTier: true, toTier: true, source: true, reason: true, createdAt: true, actor: { select: { id: true, firstNameFa: true, lastNameFa: true } } },
        },
      },
    });
    if (!m) throw notFound();
    return { tier: m.tier, tierChangedAt: m.tierChangedAt, changes: m.tierChanges };
  }
}
