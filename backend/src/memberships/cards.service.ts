import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import sharp from 'sharp';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { pageArgs, paged } from '../common/dto/common.dto';
import { badRequest, conflict, notFound } from '../common/errors';
import { zip } from '../common/zip';
import { AppConfig } from '../config/app-config';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { checkUpload, PrivateStorage, randomKey } from '../storage/storage.service';
import { CARD_KINDS, renderCardBack, renderCardFront, type CardKind, type CardView } from './card-renderer';
import type { CardListQuery, CardPhotoReviewDto, CardSettingsDto } from './memberships.dto';

/** site_settings: the domain printed on cards (and in their QR), and the date new cards are valid until. */
export const CARD_KEYS = { domain: 'card.domain', validUntil: 'card.valid_until' } as const;
type Tx = Prisma.TransactionClient;
type Side = 'front' | 'back';
const DOMAIN = /^(?=.{3,200}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
/** the photo kept for the card: 3:4-ish, big enough for 300 dpi in its 85×115-unit frame */
const PHOTO = { w: 680, h: 920 };
const today = () => new Date(new Date().toISOString().slice(0, 10));

const MEMBER = {
  id: true,
  status: true,
  tier: true,
  cardPhotoKey: true,
  cardPhotoStatus: true,
  cardPhotoNote: true,
  cardPhotoAt: true,
  user: {
    select: {
      id: true,
      firstNameFa: true,
      lastNameFa: true,
      phone: true,
      avatarUrl: true,
      userEducation: { select: { studentStatus: true, studentId: true, degreeLevel: true, verifiedAt: true, major: { select: { nameFa: true } } } },
    },
  },
} satisfies Prisma.MembershipSelect;
type Member = Prisma.MembershipGetPayload<{ select: typeof MEMBER }>;

const CARD = {
  id: true,
  membershipId: true,
  serial: true,
  kind: true,
  tier: true,
  status: true,
  validUntil: true,
  domain: true,
  nameFa: true,
  majorFa: true,
  studentId: true,
  issuedAt: true,
  revokedAt: true,
  revokeReason: true,
  issuer: { select: { firstNameFa: true, lastNameFa: true } },
} satisfies Prisma.MembershipCardSelect;

/**
 * Printed membership cards. The member uploads a photo, an admin approves it, then issues the card. Issuing gives it a
 * serial and keeps what is printed on it as it was printed: name, major, student id, photo, domain and validity. The
 * front and back are rendered for the printer from that record, so reprinting a card prints the same card. The QR
 * opens /c/<serial>/<signature>; the signature (HMAC) stops anyone from walking the serials. One active card per
 * member: issuing a new one revokes the old; revoking takes the chip (card_uid) back too.
 */
@Injectable()
export class CardsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private files: PrivateStorage,
    private cfg: AppConfig,
  ) {}

  // ───────── settings ─────────
  async settings() {
    const rows = await this.prisma.siteSetting.findMany({ where: { settingKey: { in: Object.values(CARD_KEYS) } } });
    const v = (k: string) => rows.find((r) => r.settingKey === k)?.valueFa?.trim() || null;
    const domain = v(CARD_KEYS.domain);
    const until = v(CARD_KEYS.validUntil);
    const validUntil = until && /^\d{4}-\d{2}-\d{2}$/.test(until) ? until : null;
    const [active, otherDomain] = await Promise.all([
      this.prisma.membershipCard.count({ where: { status: 'active' } }),
      domain ? this.prisma.membershipCard.count({ where: { status: 'active', domain: { not: domain } } }) : Promise.resolve(0),
    ]);
    const problems: string[] = [];
    if (!domain) problems.push('دامنهٔ سایت برای کارت‌ها تعیین نشده است');
    if (!validUntil) problems.push('تاریخ اعتبار کارت‌ها تعیین نشده است');
    else if (new Date(validUntil) <= today()) problems.push('تاریخ اعتبار کارت‌ها گذشته است');
    return { domain, validUntil, active, otherDomain, canIssue: !problems.length, problems };
  }

  async setSettings(me: AuthUser, d: CardSettingsDto) {
    const domain = d.domain
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/+$/, '');
    if (!DOMAIN.test(domain)) throw badRequest('bad_domain', 'دامنه را مثل ieee.tabrizu.ac.ir بنویسید (بدون http و مسیر)');
    if (new Date(d.validUntil) <= today()) throw badRequest('bad_valid_until', 'تاریخ اعتبار باید بعد از امروز باشد');
    const items = [
      [CARD_KEYS.domain, domain],
      [CARD_KEYS.validUntil, d.validUntil],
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
    await this.audit.log({ actorId: me.id, action: 'cards.settings', entityType: 'site_settings', details: { domain, validUntil: d.validUntil } });
    return this.settings();
  }

  // ───────── the photo ─────────
  /** The member's photo for the card: normalized to a 3:4 JPEG, kept privately, waiting for an admin. */
  async uploadPhoto(u: AuthUser, file: Express.Multer.File | undefined) {
    const m = await this.prisma.membership.findUnique({ where: { userId: u.id }, select: { id: true, status: true, cardPhotoKey: true } });
    if (!m || !['pending', 'awaiting_payment', 'approved'].includes(m.status)) throw badRequest('not_member', 'عکس کارت بعد از درخواست عضویت فرستاده می‌شود');
    await checkUpload('image', file);
    let jpeg: Buffer;
    try {
      const img = sharp(file!.buffer, { limitInputPixels: 50_000_000 }).rotate();
      const meta = await img.metadata();
      if ((meta.width ?? 0) < 300 || (meta.height ?? 0) < 400) throw badRequest('photo_small', 'عکس کوچک است؛ دست‌کم ۳۰۰×۴۰۰ پیکسل بفرستید');
      jpeg = await img
        .resize(PHOTO.w, PHOTO.h, { fit: 'cover', position: sharp.strategy.attention })
        .flatten({ background: '#ffffff' })
        .jpeg({ quality: 88, mozjpeg: true })
        .toBuffer();
    } catch (e) {
      if (e instanceof Error && 'status' in e) throw e;
      throw badRequest('bad_image', 'فایل تصویر خراب است یا خوانده نشد');
    }
    const key = `card-photos/${u.id}/${randomKey()}.jpg`;
    await this.files.put(key, jpeg, 'image/jpeg');
    await this.prisma.membership.update({ where: { id: m.id }, data: { cardPhotoKey: key, cardPhotoStatus: 'pending', cardPhotoNote: null, cardPhotoAt: new Date() } });
    // the old photo goes unless a card was printed with it (that card keeps its own photo)
    if (m.cardPhotoKey && !(await this.prisma.membershipCard.count({ where: { photoKey: m.cardPhotoKey } }))) await this.files.remove(m.cardPhotoKey).catch(() => undefined);
    await this.audit.log({ actorId: u.id, action: 'card.photo', entityType: 'memberships', entityId: m.id });
    return this.mine(u);
  }

  async photo(membershipId: bigint): Promise<Buffer> {
    const m = await this.prisma.membership.findUnique({ where: { id: membershipId }, select: { cardPhotoKey: true } });
    const b = m?.cardPhotoKey ? await this.files.read(m.cardPhotoKey) : null;
    if (!b) throw notFound('no_photo', 'عکسی فرستاده نشده است');
    return b;
  }

  async myPhoto(u: AuthUser) {
    const m = await this.prisma.membership.findUnique({ where: { userId: u.id }, select: { id: true } });
    if (!m) throw notFound('no_photo', 'عکسی فرستاده نشده است');
    return this.photo(m.id);
  }

  async reviewPhoto(me: AuthUser, membershipId: bigint, d: CardPhotoReviewDto) {
    const m = await this.prisma.membership.findUnique({ where: { id: membershipId }, select: { cardPhotoKey: true, cardPhotoStatus: true } });
    if (!m?.cardPhotoKey) throw notFound('no_photo', 'عکسی فرستاده نشده است');
    if (!d.approve && !d.note?.trim()) throw badRequest('note_required', 'دلیل رد عکس را بنویسید؛ به عضو نشان داده می‌شود');
    await this.prisma.membership.update({
      where: { id: membershipId },
      data: { cardPhotoStatus: d.approve ? 'approved' : 'rejected', cardPhotoNote: d.approve ? null : d.note!.trim() },
    });
    await this.audit.log({ actorId: me.id, action: d.approve ? 'card.photo_approve' : 'card.photo_reject', entityType: 'memberships', entityId: membershipId });
    return { status: d.approve ? 'approved' : 'rejected' };
  }

  // ───────── what the member sees ─────────
  async mine(u: AuthUser) {
    const m = await this.prisma.membership.findUnique({
      where: { userId: u.id },
      select: { id: true, cardPhotoKey: true, cardPhotoStatus: true, cardPhotoNote: true, cardPhotoAt: true, cards: { where: { status: 'active' }, select: CARD, take: 1 } },
    });
    if (!m) return null;
    const card = m.cards[0] ?? null;
    return {
      photo: m.cardPhotoKey ? { status: m.cardPhotoStatus, note: m.cardPhotoNote, at: m.cardPhotoAt } : null,
      card: card ? { serial: card.serial, kind: card.kind, validUntil: card.validUntil, issuedAt: card.issuedAt, expired: card.validUntil < today() } : null,
    };
  }

  /** The member's own active card, as an image (their digital copy). */
  async myImage(u: AuthUser, side: Side) {
    const card = await this.prisma.membershipCard.findFirst({ where: { status: 'active', membership: { userId: u.id } } });
    if (!card) throw notFound('no_card', 'کارتی صادر نشده است');
    return this.renderStored(card, side);
  }

  // ───────── the panel ─────────
  /**
   * queue: members with no active card (and whether they're ready: an approved photo); photos: photos waiting for a
   * review; issued: active cards, each with what makes it out of date (expired, another tier, another domain).
   */
  async list(q: CardListQuery) {
    const view = q.view ?? 'queue';
    const search = q.q?.trim();
    const user: Prisma.UserWhereInput | undefined = search
      ? { OR: [{ firstNameFa: { contains: search } }, { lastNameFa: { contains: search } }, { phone: { contains: search } }] }
      : undefined;
    const [queue, photos, issued] = await Promise.all([
      this.prisma.membership.count({ where: { status: 'approved', cards: { none: { status: 'active' } } } }),
      this.prisma.membership.count({ where: { status: { in: ['pending', 'awaiting_payment', 'approved'] }, cardPhotoStatus: 'pending' } }),
      this.prisma.membershipCard.count({ where: { status: 'active' } }),
    ]);
    const counts = { queue, photos, issued };
    if (view === 'issued') {
      const where: Prisma.MembershipCardWhereInput = { status: 'active', ...(user ? { membership: { user } } : {}) };
      const [items, total, s] = await Promise.all([
        this.prisma.membershipCard.findMany({
          where,
          orderBy: { issuedAt: 'desc' },
          ...pageArgs(q),
          select: { ...CARD, membership: { select: MEMBER } },
        }),
        this.prisma.membershipCard.count({ where }),
        this.settings(),
      ]);
      const now = today();
      return {
        ...paged(
          items.map(({ membership, ...c }) => {
            const kindNow = this.kindOf(membership);
            return {
              ...c,
              member: this.memberRow(membership),
              stale: { expired: c.validUntil < now, kind: kindNow !== c.kind ? kindNow : null, domain: s.domain && s.domain !== c.domain ? c.domain : null },
            };
          }),
          total,
          q,
        ),
        counts,
      };
    }
    const where: Prisma.MembershipWhereInput =
      view === 'photos'
        ? { status: { in: ['pending', 'awaiting_payment', 'approved'] }, cardPhotoStatus: 'pending', ...(user ? { user } : {}) }
        : { status: 'approved', cards: { none: { status: 'active' } }, ...(user ? { user } : {}) };
    const [items, total] = await Promise.all([
      this.prisma.membership.findMany({ where, orderBy: view === 'photos' ? { cardPhotoAt: 'asc' } : { createdAt: 'asc' }, ...pageArgs(q), select: MEMBER }),
      this.prisma.membership.count({ where }),
    ]);
    return {
      ...paged(
        items.map((m) => this.memberRow(m)),
        total,
        q,
      ),
      counts,
    };
  }

  private memberRow(m: Member) {
    const e = m.user.userEducation;
    return {
      membershipId: m.id,
      status: m.status,
      tier: m.tier,
      kind: this.kindOf(m),
      user: { id: m.user.id, firstNameFa: m.user.firstNameFa, lastNameFa: m.user.lastNameFa, phone: m.user.phone, avatarUrl: m.user.avatarUrl },
      majorFa: e?.major?.nameFa ?? null,
      studentId: e?.studentStatus === 'tabriz' ? e.studentId : null,
      photo: m.cardPhotoKey ? { status: m.cardPhotoStatus, note: m.cardPhotoNote, at: m.cardPhotoAt } : null,
    };
  }

  /** The card's color: gold for gold members, emerald for graduates, else their tier's. */
  private kindOf(m: Pick<Member, 'tier' | 'user'>): CardKind {
    if (m.tier === 'gold') return 'gold';
    const e = m.user.userEducation;
    if (e?.verifiedAt && (e.degreeLevel === 'master' || e.degreeLevel === 'phd')) return 'graduate';
    return m.tier === 'silver' ? 'silver' : 'blue';
  }

  /** What the card would look like now, marked «SAMPLE» (works before the domain is set). */
  async preview(membershipId: bigint, side: Side) {
    const m = await this.prisma.membership.findUnique({ where: { id: membershipId }, select: MEMBER });
    if (!m) throw notFound();
    const s = await this.settings();
    const kind = this.kindOf(m);
    const serial = `${CARD_KINDS[kind].prefix}-00000`;
    const domain = s.domain ?? 'example.com';
    const photo = m.cardPhotoKey ? await this.files.read(m.cardPhotoKey) : null;
    const view: CardView = {
      kind,
      nameFa: `${m.user.firstNameFa} ${m.user.lastNameFa}`,
      majorFa: m.user.userEducation?.major?.nameFa ?? null,
      studentId: m.user.userEducation?.studentStatus === 'tabriz' ? m.user.userEducation.studentId : null,
      serial,
      validUntil: s.validUntil ? new Date(s.validUntil) : new Date(Date.now() + 365 * 86_400_000),
      domain,
      url: this.url(domain, serial),
      photo,
      sample: true,
    };
    return side === 'front' ? renderCardFront(view) : renderCardBack(view);
  }

  /** Issue the member's card (revoking the one they had): needs the settings and an approved photo. */
  async issue(me: AuthUser, membershipId: bigint) {
    const s = await this.settings();
    if (!s.canIssue) throw conflict('cards_not_ready', `${s.problems.join('؛ ')}. از «تنظیمات کارت» درستش کنید.`);
    const m = await this.prisma.membership.findUnique({ where: { id: membershipId }, select: MEMBER });
    if (!m) throw notFound();
    if (m.status !== 'approved') throw badRequest('not_member', 'کارت فقط برای عضو فعال صادر می‌شود');
    if (!m.cardPhotoKey || m.cardPhotoStatus !== 'approved') throw badRequest('photo_not_approved', 'عکس کارت این عضو هنوز تأیید نشده است');
    const kind = this.kindOf(m);
    const e = m.user.userEducation;
    const card = await this.prisma.$transaction(async (tx) => {
      // one issue at a time per member
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(3, ${Number(membershipId)}::int)`;
      await this.revokeActive(tx, me.id, membershipId, 'صدور کارت جدید', false);
      for (let i = 0; ; i++) {
        const serial = `${CARD_KINDS[kind].prefix}-${String(randomInt(10_000, 100_000))}`;
        if (await tx.membershipCard.findUnique({ where: { serial }, select: { id: true } })) {
          if (i > 20) throw conflict('serial_exhausted', 'سریال آزاد پیدا نشد؛ دوباره امتحان کنید');
          continue;
        }
        return tx.membershipCard.create({
          data: {
            membershipId,
            serial,
            kind,
            tier: m.tier,
            validUntil: new Date(s.validUntil!),
            domain: s.domain!,
            nameFa: `${m.user.firstNameFa} ${m.user.lastNameFa}`,
            majorFa: e?.major?.nameFa ?? null,
            studentId: e?.studentStatus === 'tabriz' ? e.studentId : null,
            photoKey: m.cardPhotoKey!,
            issuedBy: me.id,
          },
          select: CARD,
        });
      }
    });
    await this.audit.log({ actorId: me.id, action: 'card.issue', entityType: 'membership_cards', entityId: card.id, details: { serial: card.serial, kind } });
    return card;
  }

  async revoke(me: AuthUser, cardId: bigint, reason: string) {
    const c = await this.prisma.membershipCard.findUnique({ where: { id: cardId }, select: { membershipId: true, status: true, serial: true } });
    if (!c) throw notFound();
    if (c.status !== 'active') throw conflict('card_revoked', 'این کارت قبلاً باطل شده است');
    await this.prisma.$transaction((tx) => this.revokeActive(tx, me.id, c.membershipId, reason, true));
    await this.audit.log({ actorId: me.id, action: 'card.revoke', entityType: 'membership_cards', entityId: cardId, details: { serial: c.serial, reason } });
    return { ok: true };
  }

  /** The member's active card ends; with takeChip the chip registered for them is taken back too (the card is gone). */
  async revokeActive(tx: Tx, actorId: bigint | null, membershipId: bigint, reason: string, takeChip: boolean) {
    const r = await tx.membershipCard.updateMany({
      where: { membershipId, status: 'active' },
      data: { status: 'revoked', revokedAt: new Date(), revokedBy: actorId, revokeReason: reason },
    });
    if (r.count && takeChip) await tx.membership.update({ where: { id: membershipId }, data: { cardUid: null, cardIssuedAt: null } });
    return r.count;
  }

  /** A card for the printer: rendered from what was printed on it (the same card every time). */
  async image(cardId: bigint, side: Side) {
    const c = await this.prisma.membershipCard.findUnique({ where: { id: cardId } });
    if (!c) throw notFound();
    if (c.status !== 'active') throw conflict('card_revoked', 'کارت باطل‌شده چاپ نمی‌شود');
    return this.renderStored(c, side);
  }

  /** Several active cards, front and back, in one ZIP for the printer. */
  async printZip(ids: bigint[]) {
    const cards = await this.prisma.membershipCard.findMany({ where: { id: { in: ids }, status: 'active' }, orderBy: { issuedAt: 'asc' } });
    if (!cards.length) throw badRequest('nothing_to_print', 'کارت فعالی انتخاب نشده است');
    const files: { name: string; data: Buffer }[] = [];
    for (const c of cards) {
      files.push({ name: `${c.serial}-front.png`, data: await this.renderStored(c, 'front') });
      files.push({ name: `${c.serial}-back.png`, data: await this.renderStored(c, 'back') });
    }
    return zip(files);
  }

  private async renderStored(c: Prisma.MembershipCardGetPayload<object>, side: Side) {
    const photo = await this.files.read(c.photoKey);
    const view: CardView = {
      kind: c.kind as CardKind,
      nameFa: c.nameFa,
      majorFa: c.majorFa,
      studentId: c.studentId,
      serial: c.serial,
      validUntil: c.validUntil,
      domain: c.domain,
      url: this.url(c.domain, c.serial),
      photo,
    };
    return side === 'front' ? renderCardFront(view) : renderCardBack(view);
  }

  // ───────── the QR ─────────
  /** A short signature of the serial: the QR's link can't be made up from a serial alone. */
  signature(serial: string) {
    return createHmac('sha256', Buffer.from(this.cfg.get('PII_KEY'), 'base64'))
      .update(`membership-card:${serial}`)
      .digest('base64url')
      .slice(0, 10);
  }

  url(domain: string, serial: string) {
    return `https://${domain}/c/${serial}/${this.signature(serial)}`;
  }

  /**
   * What a scanned card says: valid, expired or revoked, whose it is and the member's tier now. Signed-in staff who
   * can see members also get the photo link (to compare with the face) and the member's panel link.
   */
  async verify(serial: string, sig: string, u?: AuthUser) {
    const good = this.signature(serial);
    if (sig.length !== good.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(good))) throw notFound('card_not_found', 'کارت پیدا نشد');
    const c = await this.prisma.membershipCard.findUnique({
      where: { serial },
      select: { ...CARD, membership: { select: MEMBER } },
    });
    if (!c) throw notFound('card_not_found', 'کارت پیدا نشد');
    const member = c.membership.status === 'approved';
    const status = c.status === 'revoked' ? 'revoked' : c.validUntil < today() ? 'expired' : 'active';
    const staff = !!u && (u.isSuperAdmin || u.permissions.includes('members.view') || u.permissions.includes('members.review'));
    return {
      serial: c.serial,
      status,
      valid: status === 'active' && member,
      nameFa: c.nameFa,
      kind: c.kind,
      tier: member ? c.membership.tier : null,
      kindNow: member ? this.kindOf(c.membership) : null,
      membership: member ? 'active' : 'ended',
      validUntil: c.validUntil,
      issuedAt: c.issuedAt,
      revokedAt: c.revokedAt,
      staff: staff ? { membershipId: c.membershipId, majorFa: c.majorFa, studentId: c.studentId, phone: c.membership.user.phone, revokeReason: c.revokeReason } : null,
    };
  }

  /** The photo printed on a card (staff checking a face). */
  async cardPhoto(serial: string) {
    const c = await this.prisma.membershipCard.findUnique({ where: { serial }, select: { photoKey: true } });
    const b = c ? await this.files.read(c.photoKey) : null;
    if (!b) throw notFound();
    return b;
  }
}
