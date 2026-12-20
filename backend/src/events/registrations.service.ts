import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { MIN_PAYMENT_RIALS } from '../payments/payments.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { badRequest, conflict, forbidden, notFound } from '../common/errors';
import { randomInt } from 'node:crypto';
import { AppConfig } from '../config/app-config';
import { Prisma } from '../generated/prisma/client';
import { SmsService } from '../notify/sms.service';
import { AfterCommit } from '../common/after-commit';
import { ProtectedFiles } from '../storage/protected-files';
import { PaymentsService } from '../payments/payments.service';
import { PrismaService } from '../prisma/prisma.service';
import { TiersService } from '../memberships/tiers.service';
import { AnswerDto, RegisterDto } from './events.dto';
import { optionsOf, regState } from './events.service';
import { occupied } from './seats';
import { isOver } from './series';

type Tx = Prisma.TransactionClient;
type EventRow = Prisma.EventGetPayload<{ include: { eventFormFields: true } }>;

// codes people read out or type at the door: no 0/O, 1/I/L look-alikes
const READABLE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const readableCode = (n: number) => Array.from({ length: n }, () => READABLE[randomInt(READABLE.length)]).join('');
const ticketCode = () => readableCode(12);
const teamCode = () => readableCode(8);
const WAITLIST_HOLD_H = 24;

/** Discount for one price. Throws with a Persian reason when the code can't be used. */
/**
 * Takes one use of a discount code, atomically: two people using the last use at the same moment can't both get it
 * (the check in applyDiscount runs before, outside any lock on the code).
 */
export async function takeDiscountUse(tx: Tx, id: bigint) {
  const n = await tx.$executeRaw`UPDATE discount_codes SET used_count = used_count + 1 WHERE id = ${id} AND (max_uses IS NULL OR used_count < max_uses)`;
  if (n !== 1) throw badRequest('discount_invalid', 'ظرفیت این کد تخفیف پر شده است');
}

/** Is a use of this code still free? Locks the code's row until the transaction ends. */
export async function discountHasRoom(tx: Tx, id: bigint) {
  const [d] = await tx.$queryRaw<{ room: boolean }[]>`SELECT (max_uses IS NULL OR used_count < max_uses) AS room FROM discount_codes WHERE id = ${id} FOR UPDATE`;
  return !!d?.room;
}

/**
 * What's left to pay after a code: a percentage (the discount rounded down to the rial) or a fixed amount, never below
 * zero. Zarinpal can't charge less than MIN_PAYMENT_RIALS, so a tiny remainder is raised to that minimum; 100% off
 * stays free.
 */
export function priceAfterDiscount(base: bigint, d: { percentOff: number | null; amountOff: bigint | null }): bigint {
  const off = d.percentOff !== null ? (base * BigInt(d.percentOff)) / 100n : (d.amountOff ?? 0n);
  const amount = base > off ? base - off : 0n;
  return amount > 0n && amount < MIN_PAYMENT_RIALS ? MIN_PAYMENT_RIALS : amount;
}

export async function applyDiscount(
  db: Tx | PrismaService,
  code: string | undefined,
  ctx: { userId: bigint; isMember: boolean; base: bigint; eventId?: bigint; courseId?: bigint },
) {
  if (!code) return { amount: ctx.base, discount: null as null | { id: bigint; code: string; off: bigint } };
  const d = await db.discountCode.findUnique({ where: { code: code.trim().toUpperCase() } });
  const now = new Date();
  const bad = (m: string) => badRequest('discount_invalid', m);
  if (!d || !d.isActive) throw bad('کد تخفیف معتبر نیست');
  if ((d.validFrom && d.validFrom > now) || (d.validUntil && d.validUntil <= now)) throw bad('مهلت این کد تخفیف تمام شده یا هنوز شروع نشده است');
  if (d.maxUses !== null && d.usedCount >= d.maxUses) throw bad('ظرفیت این کد تخفیف پر شده است');
  const forEvent = ctx.eventId !== undefined;
  const scopeOk =
    d.appliesTo === 'all' ||
    (forEvent
      ? d.appliesTo === 'events' || (d.appliesTo === 'one_event' && d.eventId === ctx.eventId)
      : d.appliesTo === 'courses' || (d.appliesTo === 'one_course' && d.courseId === ctx.courseId));
  if (!scopeOk) throw bad('این کد برای این مورد نیست');
  if (d.membersOnly && !ctx.isMember) throw bad('این کد فقط برای اعضای انجمن است');
  const usedByMe = forEvent
    ? await db.eventRegistration.count({ where: { userId: ctx.userId, discountCodeId: d.id, status: { not: 'cancelled' } } })
    : // enrolling again in the same course replaces its unpaid attempt, so that one doesn't count; an unpaid
      // enrollment in another course does (otherwise both could be paid, and a once-per-person code used twice)
      await db.enrollment.count({ where: { userId: ctx.userId, discountCodeId: d.id, NOT: { courseId: ctx.courseId, status: 'pending_payment' } } });
  if (usedByMe) throw bad('این کد را قبلاً استفاده کرده‌اید');
  const amount = priceAfterDiscount(ctx.base, d);
  return { amount, discount: { id: d.id, code: d.code, off: ctx.base - amount } };
}

@Injectable()
export class RegistrationsService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Registrations');
  private timer?: NodeJS.Timeout;

  constructor(
    private prisma: PrismaService,
    private payments: PaymentsService,
    private sms: SmsService,
    private audit: AuditService,
    private cfg: AppConfig,
    private files: ProtectedFiles,
    private tiers: TiersService,
  ) {}

  onModuleInit() {
    this.payments.register('event', {
      canAccept: (tx, paymentId) => this.canAccept(tx, paymentId),
      onPaid: (tx, paymentId, after) => this.onPaid(tx, paymentId, after),
      onFailed: async (paymentId) => {
        const r = await this.prisma.eventRegistration.findFirst({ where: { paymentId }, select: { event: { select: { slug: true } } } });
        return { redirectPath: r ? `/events/${r.event.slug}` : '/payments/result' };
      },
      onRefunded: (tx, paymentId, actorId, after) => this.onRefunded(tx, paymentId, actorId, after),
    });
    // expired payment holds give their seat back (and promote the waitlist) once a minute
    if (this.cfg.get('NODE_ENV') !== 'test' && this.cfg.get('QUEUE_WORKER'))
      this.timer = setInterval(() => void this.releaseExpired().catch((e: Error) => this.log.warn(e.message)), 60_000);
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private lock(tx: Tx, eventId: bigint) {
    // serializes seat decisions per event (namespace 1 = events)
    return tx.$executeRaw`SELECT pg_advisory_xact_lock(1, ${Number(eventId)}::int)`;
  }

  /** Price preview for the register button (member price, the member's tier discount, then a code). */
  async quote(u: AuthUser, slug: string, code?: string) {
    const e = await this.prisma.event.findFirst({ where: { slug, status: 'published', archivedAt: null } });
    if (!e) throw notFound('event_not_found', 'رویداد پیدا نشد');
    const s = await this.tiers.standing(u.id);
    const p = this.tiers.price(e, s);
    const r = await applyDiscount(this.prisma, code, { userId: u.id, isMember: s.isMember, base: p.base, eventId: e.id });
    return {
      price: e.price,
      memberPrice: e.memberPrice,
      isMember: s.isMember,
      tier: p.memberTier ? { kind: p.memberTier, off: p.tierOff } : null,
      base: p.base,
      discount: r.discount ? { code: r.discount.code, off: r.discount.off } : null,
      amount: r.amount,
    };
  }

  private validateAnswers(e: EventRow, userId: bigint, answers: AnswerDto[] = []) {
    const byId = new Map(answers.map((a) => [a.fieldId.toString(), a.value]));
    if (byId.size !== answers.length) throw badRequest('duplicate_answer', 'به یک سؤال دو بار پاسخ داده شده است');
    for (const k of byId.keys()) if (!e.eventFormFields.some((f) => f.id.toString() === k)) throw badRequest('bad_field', 'سؤال متعلق به این رویداد نیست');
    const out: { fieldId: bigint; value: string | null }[] = [];
    for (const f of e.eventFormFields) {
      const raw = byId.get(f.id.toString());
      const empty = raw === undefined || raw === null || raw === '' || (Array.isArray(raw) && !raw.length) || (f.fieldType === 'checkbox' && raw !== true && raw !== 'true');
      const fail = (m: string) => badRequest('answer_invalid', `«${f.labelFa}»: ${m}`, { fieldId: f.id.toString() });
      if (empty) {
        if (f.isRequired) throw fail(f.fieldType === 'checkbox' ? 'باید تأیید شود' : 'الزامی است');
        if (f.fieldType === 'checkbox' && raw !== undefined) out.push({ fieldId: f.id, value: 'false' });
        continue;
      }
      const opts = optionsOf(f.options) ?? [];
      let value: string;
      switch (f.fieldType) {
        case 'text':
        case 'textarea': {
          if (typeof raw !== 'string') throw fail('متن وارد کنید');
          const max = f.fieldType === 'text' ? 300 : 3000;
          if (raw.trim().length > max) throw fail(`حداکثر ${max} کاراکتر`);
          value = raw.trim();
          break;
        }
        case 'number':
          if (!Number.isFinite(Number(raw)) || String(raw).trim() === '') throw fail('عدد وارد کنید');
          value = String(Number(raw));
          break;
        case 'select':
          if (typeof raw !== 'string' || !opts.includes(raw)) throw fail('یکی از گزینه‌ها را انتخاب کنید');
          value = raw;
          break;
        case 'multiselect':
          if (!Array.isArray(raw) || raw.some((x) => typeof x !== 'string' || !opts.includes(x)) || new Set(raw).size !== raw.length) throw fail('گزینه‌ها معتبر نیستند');
          value = JSON.stringify(raw);
          break;
        case 'checkbox':
          value = 'true';
          break;
        case 'file':
          // only a file this same user uploaded through /me/uploads/form (not someone else's, not any URL)
          if (typeof raw !== 'string' || !this.files.ownedBy(raw, userId, 'form')) throw fail('فایل را از طریق آپلود فرم بفرستید');
          value = raw;
          break;
        default:
          throw fail('نوع سؤال ناشناخته');
      }
      out.push({ fieldId: f.id, value });
    }
    return out;
  }

  /**
   * Register for an event. Free → confirmed (ticket right away). Paid → seat held PAYMENT_HOLD_MIN minutes and a
   * gateway link returned. Full → waitlist if the event has one. Team events: create a team or join with a code.
   */
  async register(u: AuthUser, slug: string, d: RegisterDto) {
    const e = await this.prisma.event.findFirst({ where: { slug, status: 'published', archivedAt: null }, include: { eventFormFields: true } });
    if (!e) throw notFound('event_not_found', 'رویداد پیدا نشد');
    const answers = this.validateAnswers(e, u.id, d.answers);
    if (e.isTeamBased && !d.team) throw badRequest('team_required', 'تیم بسازید یا با کد به تیمی بپیوندید');
    if (!e.isTeamBased && d.team) throw badRequest('not_team_event', 'این رویداد تیمی نیست');
    const standing = await this.tiers.standing(u.id);
    const holdMin = this.cfg.get('PAYMENT_HOLD_MIN');

    const after = new AfterCommit();
    const res = await this.prisma.$transaction(
      async (tx) => {
        await this.lock(tx, e.id);
        // read again under the lock: the event may have been cancelled, closed or resized since the read above
        const ev = await tx.event.findUniqueOrThrow({ where: { id: e.id } });
        if (ev.status === 'cancelled') throw conflict('registration_cancelled', 'رویداد لغو شده است');
        if (ev.status !== 'published' || ev.archivedAt) throw notFound('event_not_found', 'رویداد پیدا نشد');
        await this.releaseExpiredTx(tx, e.id, after);
        // people already waiting get free seats (e.g. after the capacity was raised) before a newcomer does
        await this.promoteTx(tx, e.id, after);
        const existing = await tx.eventRegistration.findUnique({ where: { eventId_userId: { eventId: e.id, userId: u.id } } });
        if (existing && existing.status !== 'cancelled')
          throw conflict('already_registered', existing.status === 'pending_payment' ? 'ثبت‌نام شما منتظر پرداخت است' : 'قبلاً ثبت‌نام کرده‌اید');
        const taken = (await occupied(tx, [e.id])).get(e.id) ?? 0;
        const st = regState(ev, taken);
        if (!['open', 'waitlist'].includes(st.state)) {
          const msg: Record<string, string> = {
            cancelled: 'رویداد لغو شده است',
            ended: 'رویداد تمام شده است',
            not_open: 'ثبت‌نام هنوز شروع نشده است',
            closed: 'مهلت ثبت‌نام تمام شده است',
            full: 'ظرفیت تکمیل است',
            walk_in: 'این رویداد ثبت‌نام ندارد؛ ورود برای همه آزاد است',
          };
          throw conflict(`registration_${st.state}`, msg[st.state] ?? 'ثبت‌نام ممکن نیست');
        }
        const waitlisted = st.state === 'waitlist';
        const tiered = this.tiers.price(ev, standing);
        const base = tiered.base;
        // no discount on the waitlist: the code is checked again when a seat opens
        const priced = waitlisted ? { amount: base, discount: null } : await applyDiscount(tx, d.discountCode, { userId: u.id, isMember: standing.isMember, base, eventId: e.id });

        let teamId: bigint | null = null;
        let team: { id: bigint; name: string; inviteCode: string } | null = null;
        if (d.team?.mode === 'create') {
          if (!d.team.name) throw badRequest('team_name', 'نام تیم را وارد کنید');
          if (await tx.eventTeam.findUnique({ where: { eventId_name: { eventId: e.id, name: d.team.name } } })) throw conflict('team_name_taken', 'این نام تیم قبلاً گرفته شده است');
          team = await tx.eventTeam.create({
            data: { eventId: e.id, name: d.team.name, leaderUserId: u.id, inviteCode: teamCode() },
            select: { id: true, name: true, inviteCode: true },
          });
          teamId = team.id;
        } else if (d.team?.mode === 'join') {
          const t = await tx.eventTeam.findFirst({ where: { eventId: e.id, inviteCode: (d.team.code ?? '').toUpperCase() } });
          if (!t) throw badRequest('team_code', 'کد تیم معتبر نیست');
          const size = await tx.eventRegistration.count({ where: { teamId: t.id, status: { not: 'cancelled' } } });
          if (ev.maxTeamSize !== null && size >= ev.maxTeamSize) throw conflict('team_full', 'تیم کامل است');
          teamId = t.id;
          team = { id: t.id, name: t.name, inviteCode: '' };
        }

        const status = waitlisted ? 'waitlisted' : priced.amount > 0n ? 'pending_payment' : 'confirmed';
        const data = {
          status,
          teamId,
          amount: priced.amount,
          discountCodeId: priced.discount?.id ?? null,
          memberTier: tiered.memberTier,
          tierOff: tiered.memberTier ? tiered.tierOff : null,
          paymentId: null,
          cancelledAt: null,
          createdAt: new Date(),
          holdExpiresAt: status === 'pending_payment' ? new Date(Date.now() + holdMin * 60_000) : null,
          checkinCode: status === 'confirmed' ? ticketCode() : null,
        };
        const reg = existing
          ? await tx.eventRegistration.update({ where: { id: existing.id }, data })
          : await tx.eventRegistration.create({ data: { ...data, eventId: e.id, userId: u.id } });
        await tx.registrationAnswer.deleteMany({ where: { registrationId: reg.id } });
        if (answers.length) await tx.registrationAnswer.createMany({ data: answers.map((a) => ({ ...a, registrationId: reg.id })) });
        if (priced.discount) await takeDiscountUse(tx, priced.discount.id);
        return { reg, team: team && team.inviteCode ? team : team ? { id: team.id, name: team.name } : null };
      },
      { timeout: 20_000 },
    );

    await after.run(); // people promoted from the waitlist while expired holds were released
    const { reg } = res;
    if (reg.status === 'confirmed') await this.sms.notify((await this.phone(u.id))!, `ثبت‌نام شما در «${e.titleFa}» قطعی شد. بلیت: پنل کاربری › رویدادها`);
    if (reg.status === 'waitlisted') await this.sms.notify((await this.phone(u.id))!, `در فهرست انتظار «${e.titleFa}» قرار گرفتید؛ در صورت خالی شدن ظرفیت به شما اطلاع می‌دهیم.`);
    if (reg.status !== 'pending_payment') return { registration: await this.mine(u.id, reg.id), team: res.team };
    const pay = await this.startPayment(u.id, reg.id, e.titleFa);
    return { registration: await this.mine(u.id, reg.id), team: res.team, payUrl: pay.payUrl };
  }

  private async phone(userId: bigint) {
    return (await this.prisma.user.findUnique({ where: { id: userId }, select: { phone: true } }))?.phone;
  }

  private async startPayment(userId: bigint, regId: bigint, title: string) {
    const reg = await this.prisma.eventRegistration.findUniqueOrThrow({ where: { id: regId } });
    if (reg.paymentId)
      await this.prisma.payment.updateMany({ where: { id: reg.paymentId, status: 'pending' }, data: { status: 'failed', failureReason: 'replaced by a new attempt' } });
    try {
      const p = await this.payments.start(userId, reg.amount, 'event', `ثبت‌نام: ${title}`.slice(0, 250));
      await this.prisma.eventRegistration.update({ where: { id: regId }, data: { paymentId: p.paymentId } });
      return p;
    } catch (err) {
      // gateway down: give the seat back right away
      await this.release(regId, 'gateway');
      throw err;
    }
  }

  /** Pay (again) for a pending registration. An expired hold is renewed if a seat is still free. */
  async pay(u: AuthUser, regId: bigint) {
    const reg = await this.prisma.eventRegistration.findFirst({ where: { id: regId, userId: u.id }, include: { event: true } });
    if (!reg) throw notFound();
    if (reg.status !== 'pending_payment') throw badRequest('not_pending', 'این ثبت‌نام منتظر پرداخت نیست');
    if (!reg.holdExpiresAt || reg.holdExpiresAt <= new Date()) {
      await this.prisma.$transaction(async (tx) => {
        await this.lock(tx, reg.eventId);
        const ev = await tx.event.findUniqueOrThrow({ where: { id: reg.eventId } });
        const taken = (await occupied(tx, [reg.eventId])).get(reg.eventId) ?? 0;
        if (!['open', 'waitlist'].includes(regState(ev, taken).state) || (ev.capacity !== null && taken >= ev.capacity))
          throw conflict('registration_full', 'مهلت پرداخت تمام شد و ظرفیت پر شده است');
        await tx.eventRegistration.update({ where: { id: regId }, data: { holdExpiresAt: new Date(Date.now() + this.cfg.get('PAYMENT_HOLD_MIN') * 60_000) } });
      });
    }
    return this.startPayment(u.id, regId, reg.event.titleFa);
  }

  /**
   * Before verify: a payment whose hold already ran out is accepted only if a seat is still free (checked under
   * the event lock, so a late payment can't overbook). Otherwise it stays unverified and the gateway refunds it.
   */
  private async canAccept(tx: Tx, paymentId: bigint) {
    const reg = await tx.eventRegistration.findFirst({ where: { paymentId }, include: { event: true } });
    if (!reg) return { ok: false as const, reason: 'no_registration', message: 'ثبت‌نام پیدا نشد' };
    await this.lock(tx, reg.eventId);
    const cur = await tx.eventRegistration.findUniqueOrThrow({ where: { id: reg.id } });
    if (cur.status === 'confirmed') return { ok: true as const };
    if (cur.status === 'pending_payment' && cur.holdExpiresAt && cur.holdExpiresAt > new Date()) return { ok: true as const };
    // the hold ran out (cancelled, or about to be): take a seat now if one is free
    const taken = (await occupied(tx, [reg.eventId])).get(reg.eventId) ?? 0;
    const ended = isOver(reg.event);
    if (reg.event.status !== 'published' || ended) return { ok: false as const, reason: 'event_closed', message: 'رویداد دیگر ثبت‌نام نمی‌پذیرد' };
    if (reg.event.capacity !== null && taken >= reg.event.capacity) return { ok: false as const, reason: 'registration_full', message: 'مهلت پرداخت تمام شد و ظرفیت پر شده است' };
    // its discount use was given back when the hold ran out; the code may have been used up since
    if (cur.status === 'cancelled' && cur.discountCodeId && !(await discountHasRoom(tx, cur.discountCodeId)))
      return { ok: false as const, reason: 'discount_used_up', message: 'ظرفیت کد تخفیف پیش از پرداخت شما پر شد' };
    return { ok: true as const };
  }

  /** Payment verified (inside the payment's transaction, after canAccept). */
  private async onPaid(tx: Tx, paymentId: bigint, after: AfterCommit) {
    const reg = await tx.eventRegistration.findFirst({
      where: { paymentId },
      include: { event: { select: { slug: true, titleFa: true, capacity: true } }, user: { select: { phone: true } } },
    });
    if (!reg) throw new Error(`payment ${paymentId} has no registration`);
    if (reg.status !== 'confirmed') {
      const late = reg.status === 'cancelled';
      await tx.eventRegistration.update({
        where: { id: reg.id },
        data: { status: 'confirmed', holdExpiresAt: null, cancelledAt: null, checkinCode: reg.checkinCode ?? ticketCode() },
      });
      if (late && reg.discountCodeId)
        await tx.$executeRaw`UPDATE discount_codes SET used_count = LEAST(used_count + 1, COALESCE(max_uses, used_count + 1)) WHERE id = ${reg.discountCodeId}`;
      if (late) this.log.log(`registration ${reg.id}: paid after its hold expired — a seat was still free`);
      const phone = reg.user.phone;
      after.add(() => this.sms.notify(phone, `پرداخت انجام شد؛ ثبت‌نام شما در «${reg.event.titleFa}» قطعی است.`));
    }
    return { redirectPath: `/events/${reg.event.slug}` };
  }

  private async onRefunded(tx: Tx, paymentId: bigint, actorId: bigint, after: AfterCommit) {
    const reg = await tx.eventRegistration.findFirst({ where: { paymentId } });
    if (!reg || reg.status === 'cancelled') return;
    await this.lock(tx, reg.eventId);
    await tx.eventRegistration.update({ where: { id: reg.id }, data: { status: 'cancelled', cancelledAt: new Date(), checkinCode: null } });
    await this.audit.log({ actorId, action: 'registration.cancel_refund', entityType: 'event_registrations', entityId: reg.id }, tx);
    await this.teamAfterLeave(tx, [reg.teamId], after);
    await this.promoteTx(tx, reg.eventId, after);
  }

  /** User cancels. Paid & confirmed registrations go through a refund (contact the branch) instead. */
  async cancel(u: AuthUser, regId: bigint) {
    const reg = await this.prisma.eventRegistration.findFirst({ where: { id: regId, userId: u.id }, include: { event: true } });
    if (!reg || reg.status === 'cancelled') throw notFound();
    if (reg.event.startsAt <= new Date()) throw badRequest('event_started', 'رویداد شروع شده است؛ انصراف ممکن نیست');
    if (reg.status === 'confirmed' && reg.amount > 0n) throw badRequest('paid_cancel', 'برای انصراف و بازگشت وجه با انجمن تماس بگیرید');
    await this.release(regId, 'user');
    return { ok: true };
  }

  /** Cancels a registration (gives back its discount use if it never paid) and promotes the waitlist. */
  private async release(regId: bigint, why: string) {
    const after = new AfterCommit();
    await this.prisma.$transaction(async (tx) => {
      const reg = await tx.eventRegistration.findUniqueOrThrow({ where: { id: regId } });
      await this.lock(tx, reg.eventId);
      const r = await tx.eventRegistration.updateMany({
        where: { id: regId, status: { not: 'cancelled' } },
        data: { status: 'cancelled', cancelledAt: new Date(), holdExpiresAt: null, checkinCode: null },
      });
      if (!r.count) return;
      if (reg.discountCodeId && reg.status === 'pending_payment')
        await tx.$executeRaw`UPDATE discount_codes SET used_count = GREATEST(used_count - 1, 0) WHERE id = ${reg.discountCodeId}`;
      await this.teamAfterLeave(tx, [reg.teamId], after);
      if (reg.status !== 'waitlisted') await this.promoteTx(tx, reg.eventId, after);
      this.log.debug(`registration ${regId} released (${why})`);
    });
    await after.run();
  }

  /** Expired payment holds → cancelled. Called before seat decisions and once a minute. */
  async releaseExpired() {
    const events = await this.prisma.eventRegistration.findMany({
      where: { status: 'pending_payment', holdExpiresAt: { lte: new Date() } },
      select: { eventId: true },
      distinct: ['eventId'],
    });
    for (const { eventId } of events) {
      const after = new AfterCommit();
      await this.prisma.$transaction(async (tx) => {
        await this.lock(tx, eventId);
        await this.releaseExpiredTx(tx, eventId, after);
      });
      await after.run();
    }
    return events.length;
  }

  private async releaseExpiredTx(tx: Tx, eventId: bigint, after: AfterCommit) {
    const expired = await tx.eventRegistration.findMany({
      where: { eventId, status: 'pending_payment', holdExpiresAt: { lte: new Date() } },
      select: { id: true, discountCodeId: true, teamId: true },
    });
    if (!expired.length) return;
    await tx.eventRegistration.updateMany({ where: { id: { in: expired.map((r) => r.id) } }, data: { status: 'cancelled', cancelledAt: new Date(), holdExpiresAt: null } });
    for (const r of expired) if (r.discountCodeId) await tx.$executeRaw`UPDATE discount_codes SET used_count = GREATEST(used_count - 1, 0) WHERE id = ${r.discountCodeId}`;
    await this.teamAfterLeave(
      tx,
      expired.map((r) => r.teamId),
      after,
    );
    await this.promoteTx(tx, eventId, after);
  }

  /**
   * After people leave (cancel, refund, an expired payment hold): a team nobody is left in is removed, so its name
   * can be used again, unless it already has scores. A team whose leader left gets the longest-standing member as
   * its new leader (only the leader sees the invite code).
   */
  private async teamAfterLeave(tx: Tx, teamIds: (bigint | null)[], after: AfterCommit) {
    for (const id of new Set(teamIds.filter((x): x is bigint => x !== null).map(String))) {
      const teamId = BigInt(id);
      const t = await tx.eventTeam.findUnique({
        where: { id: teamId },
        include: { _count: { select: { competitionScores: true } }, event: { select: { titleFa: true, minTeamSize: true } } },
      });
      if (!t) continue;
      const left = await tx.eventRegistration.findMany({
        where: { teamId, status: { not: 'cancelled' } },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: { userId: true, status: true, user: { select: { phone: true } } },
      });
      if (!left.length) {
        if (t._count.competitionScores) continue; // its results stay on the board
        await tx.eventRegistration.updateMany({ where: { teamId }, data: { teamId: null } });
        await tx.eventTeam.delete({ where: { id: teamId } });
        continue;
      }
      let leader = left.find((m) => m.userId === t.leaderUserId);
      if (!leader) {
        leader = left[0];
        const next = leader;
        await tx.eventTeam.update({ where: { id: teamId }, data: { leaderUserId: next.userId } });
        after.add(() => this.sms.notify(next.user.phone, `سرپرست تیم «${t.name}» در «${t.event.titleFa}» انصراف داد و شما سرپرست تیم شدید. کد دعوت در پنل کاربری است.`));
      }
      const confirmed = left.filter((m) => m.status === 'confirmed').length;
      const min = t.event.minTeamSize;
      if (min && confirmed < min) {
        const phone = leader.user.phone;
        after.add(() =>
          this.sms.notify(phone, `تیم «${t.name}» در «${t.event.titleFa}» با رفتن یک عضو ${confirmed} عضو قطعی دارد؛ حداقل ${min} نفر لازم است و تیم ناقص امتیاز نمی‌گیرد.`),
        );
      }
    }
  }

  /** Gives free seats to the waitlist now (after the organizers raised the capacity, say). Returns how many moved. */
  async promote(eventId: bigint) {
    const after = new AfterCommit();
    const moved = await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, eventId);
      const before = await tx.eventRegistration.count({ where: { eventId, status: 'waitlisted' } });
      if (!before) return 0;
      await this.promoteTx(tx, eventId, after);
      return before - (await tx.eventRegistration.count({ where: { eventId, status: 'waitlisted' } }));
    });
    await after.run();
    return moved;
  }

  /** Fills free seats from the waitlist, oldest first. Free events confirm; paid ones get a 24h payment hold. */
  private async promoteTx(tx: Tx, eventId: bigint, after: AfterCommit) {
    const e = await tx.event.findUniqueOrThrow({ where: { id: eventId } });
    // served while registration is open, even if the organizers have since turned the waitlist off (that only stops
    // new people joining it): otherwise newcomers would take the seats of the people already waiting
    if (e.status !== 'published' || (e.registrationClosesAt ?? e.startsAt) <= new Date()) return;
    let free = e.capacity === null ? Infinity : e.capacity - ((await occupied(tx, [eventId])).get(eventId) ?? 0);
    if (free <= 0) return;
    const next = await tx.eventRegistration.findMany({
      where: { eventId, status: 'waitlisted' },
      orderBy: { createdAt: 'asc' },
      take: Number.isFinite(free) ? free : 1000,
      include: { user: { select: { id: true, phone: true } } },
    });
    const app = this.cfg.get('APP_URL').replace(/\/$/, '');
    for (const r of next) {
      if (free-- <= 0) break;
      // priced as of now: the tier the member has when the seat opens
      const tiered = this.tiers.price(e, await this.tiers.standing(r.userId));
      const amount = tiered.base;
      const tier = { memberTier: tiered.memberTier, tierOff: tiered.memberTier ? tiered.tierOff : null };
      if (amount === 0n) {
        await tx.eventRegistration.update({ where: { id: r.id }, data: { status: 'confirmed', amount, ...tier, checkinCode: ticketCode() } });
        after.add(() => this.sms.notify(r.user.phone, `از فهرست انتظار «${e.titleFa}» جا باز شد؛ ثبت‌نام شما قطعی است.`));
      } else {
        await tx.eventRegistration.update({
          where: { id: r.id },
          data: { status: 'pending_payment', amount, ...tier, holdExpiresAt: new Date(Date.now() + WAITLIST_HOLD_H * 3_600_000) },
        });
        after.add(() => this.sms.notify(r.user.phone, `از فهرست انتظار «${e.titleFa}» جا باز شد. تا ${WAITLIST_HOLD_H} ساعت برای پرداخت فرصت دارید: ${app}/events/${e.slug}`));
      }
    }
  }

  // ───────── reads ─────────
  private readonly MINE = {
    id: true,
    status: true,
    amount: true,
    holdExpiresAt: true,
    checkinCode: true,
    createdAt: true,
    cancelledAt: true,
    event: {
      select: {
        id: true,
        slug: true,
        titleFa: true,
        titleEn: true,
        coverUrl: true,
        startsAt: true,
        endsAt: true,
        seriesOpen: true,
        archivedAt: true,
        venueFa: true,
        isOnline: true,
        onlineLink: true,
        status: true,
        hasCertificate: true,
      },
    },
    team: { select: { id: true, name: true, inviteCode: true, leaderUserId: true } },
    payment: { select: { id: true, status: true, refId: true, paidAt: true } },
    discountCode: { select: { code: true } },
  } satisfies Prisma.EventRegistrationSelect;

  private shapeMine(userId: bigint, r: Prisma.EventRegistrationGetPayload<{ select: RegistrationsService['MINE'] }>) {
    const confirmed = r.status === 'confirmed';
    return {
      ...r,
      checkinCode: confirmed ? r.checkinCode : null,
      event: { ...r.event, onlineLink: confirmed ? r.event.onlineLink : null },
      // only the leader sees the invite code
      team: r.team ? { id: r.team.id, name: r.team.name, isLeader: r.team.leaderUserId === userId, inviteCode: r.team.leaderUserId === userId ? r.team.inviteCode : null } : null,
    };
  }

  async mine(userId: bigint, regId: bigint) {
    const r = await this.prisma.eventRegistration.findFirst({ where: { id: regId, userId }, select: this.MINE });
    if (!r) throw notFound();
    return this.shapeMine(userId, r);
  }

  async listMine(userId: bigint) {
    const rows = await this.prisma.eventRegistration.findMany({ where: { userId, status: { not: 'cancelled' } }, select: this.MINE, orderBy: { event: { startsAt: 'desc' } } });
    return rows.map((r) => this.shapeMine(userId, r));
  }

  async team(u: AuthUser, regId: bigint) {
    const reg = await this.prisma.eventRegistration.findFirst({ where: { id: regId, userId: u.id }, select: { teamId: true } });
    if (!reg) throw notFound();
    if (!reg.teamId) throw badRequest('no_team', 'این ثبت‌نام تیمی نیست');
    const t = await this.prisma.eventTeam.findUniqueOrThrow({
      where: { id: reg.teamId },
      include: {
        event: { select: { minTeamSize: true } },
        eventRegistrations: {
          where: { status: { not: 'cancelled' } },
          select: { status: true, user: { select: { id: true, firstNameFa: true, lastNameFa: true, avatarUrl: true } } },
        },
      },
    });
    return {
      id: t.id,
      name: t.name,
      inviteCode: t.leaderUserId === u.id ? t.inviteCode : null,
      members: t.eventRegistrations.map((r) => ({ ...r.user, status: r.status, isLeader: r.user.id === t.leaderUserId })),
      // a team with fewer confirmed members than this gets no score (see CompetitionService.setScores)
      minSize: t.event.minTeamSize,
      confirmed: t.eventRegistrations.filter((r) => r.status === 'confirmed').length,
    };
  }

  /** Admin: manual confirm (paid offline) or cancel. */
  async adminSetStatus(actor: AuthUser, regId: bigint, status: 'confirmed' | 'cancelled', note?: string | null) {
    const reg = await this.prisma.eventRegistration.findUnique({ where: { id: regId } });
    if (!reg) throw notFound();
    if (status === 'cancelled') {
      if (reg.paymentId && (await this.prisma.payment.findUnique({ where: { id: reg.paymentId } }))?.status === 'paid')
        throw badRequest('paid_registration', 'این ثبت‌نام پرداخت شده است؛ از بخش پرداخت‌ها بازگشت وجه بزنید');
      await this.release(regId, 'admin');
    } else {
      if (reg.status === 'confirmed') return { ok: true };
      await this.prisma.$transaction(async (tx) => {
        await tx.eventRegistration.update({
          where: { id: regId },
          data: { status: 'confirmed', holdExpiresAt: null, cancelledAt: null, checkinCode: reg.checkinCode ?? ticketCode() },
        });
        // paid in person: the online payment still open for it must not go through as well (the gateway gives
        // unverified money back)
        if (reg.paymentId)
          await tx.payment.updateMany({
            where: { id: reg.paymentId, status: 'pending' },
            data: { status: 'failed', failureReason: 'confirmed by the organizers (paid in person)' },
          });
      });
    }
    await this.audit.log({ actorId: actor.id, action: `registration.${status}`, entityType: 'event_registrations', entityId: regId, details: note ? { note } : undefined });
    return { ok: true };
  }

  assertOwn(u: AuthUser, reg: { userId: bigint } | null) {
    if (!reg || reg.userId !== u.id) throw forbidden();
  }
}
