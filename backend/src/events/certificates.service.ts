import { Injectable, OnModuleInit } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { badRequest, conflict, notFound } from '../common/errors';
import { AppConfig } from '../config/app-config';
import { Prisma } from '../generated/prisma/client';
import { JobsService } from '../jobs/jobs.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { type CertColors, type CertificateView, DEFAULT_COLORS, renderCertificatePdf, renderCertificatePng } from './certificate-renderer';
import { pageArgs, paged } from '../common/dto/common.dto';
import { CertificatesQuery, LegacyCertificateDto } from './events.dto';
import { isOver } from './series';

const NOT_COUNTED = ['break']; // session types that don't count toward attendance

/** One valid certificate per person and event / course is a unique index: losing that race is "already has one". */
const alreadyIssued = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

/** certificate.colors setting: JSON like {"brand":"#00629B","ink":"#111111"} — only #rrggbb values are used. */
function parseColors(v: string | null): Partial<CertColors> | null {
  if (!v) return null;
  try {
    const o = JSON.parse(v) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(o).filter(([k, x]) => k in DEFAULT_COLORS && typeof x === 'string' && /^#[0-9a-fA-F]{6}$/.test(x))) as Partial<CertColors>;
  } catch {
    return null;
  }
}

@Injectable()
export class CertificatesService implements OnModuleInit {
  constructor(
    private prisma: PrismaService,
    private storage: StorageService,
    private jobs: JobsService,
    private cfg: AppConfig,
    private audit: AuditService,
  ) {}

  onModuleInit() {
    this.jobs.handle<{ id: string }>('certificate.render', (d) => this.render(BigInt(d.id)));
  }

  private async settings() {
    const rows = await this.prisma.siteSetting.findMany({ where: { settingKey: { startsWith: 'certificate.' } } });
    const get = (k: string) => rows.find((r) => r.settingKey === `certificate.${k}`);
    return {
      prefix: get('code_prefix')?.valueEn || get('code_prefix')?.valueFa || 'TBZ_',
      signerNameFa: get('signer_name')?.valueFa ?? null,
      signerNameEn: get('signer_name')?.valueEn ?? null,
      signerTitleFa: get('signer_title')?.valueFa ?? null,
      signerTitleEn: get('signer_title')?.valueEn ?? null,
      signatureUrl: get('signature_url')?.valueFa || get('signature_url')?.valueEn || null,
      backgroundUrl: get('background_url')?.valueFa || get('background_url')?.valueEn || null,
      colors: parseColors(get('colors')?.valueEn ?? get('colors')?.valueFa ?? null),
    };
  }

  private async nextCode(tx: Prisma.TransactionClient, prefix: string) {
    const [{ n }] = await tx.$queryRaw<{ n: bigint }[]>`SELECT nextval('certificate_code_seq') AS n`;
    return `${prefix}${n.toString().padStart(6, '0')}`;
  }

  /** Attendance % per confirmed registration (break sessions don't count). */
  async eligibility(eventId: bigint) {
    const e = await this.prisma.event.findUnique({ where: { id: eventId }, include: { eventSessions: { select: { id: true, sessionType: true } } } });
    if (!e) throw notFound('event_not_found', 'رویداد پیدا نشد');
    const counted = e.eventSessions.filter((s) => !NOT_COUNTED.includes(s.sessionType)).map((s) => s.id);
    const regs = await this.prisma.eventRegistration.findMany({
      where: { eventId, status: 'confirmed' },
      select: {
        id: true,
        userId: true,
        user: { select: { firstNameFa: true, lastNameFa: true, firstNameEn: true, lastNameEn: true } },
        sessionAttendances: { where: { sessionId: { in: counted } }, select: { sessionId: true } },
      },
    });
    const issued = new Map(
      (await this.prisma.certificate.findMany({ where: { eventId, revokedAt: null }, select: { userId: true, code: true } })).map((c) => [c.userId?.toString(), c.code]),
    );
    return {
      event: e,
      rows: regs.map((r) => {
        const attended = r.sessionAttendances.length;
        const percent = counted.length ? Math.floor((attended * 100) / counted.length) : 0;
        const eligible = e.certificateMinAttendance === null ? attended > 0 : percent >= e.certificateMinAttendance;
        return {
          registrationId: r.id,
          userId: r.userId,
          user: r.user,
          attended,
          sessions: counted.length,
          percent,
          eligible,
          certificateCode: issued.get(r.userId.toString()) ?? null,
        };
      }),
    };
  }

  /** Issues attendance certificates to everyone eligible who doesn't have one yet; PDFs are made in the background. */
  async issueForEvent(actor: AuthUser, eventId: bigint, opts: { beforeEnd?: boolean } = {}) {
    const { event: e, rows } = await this.eligibility(eventId);
    if (!e.hasCertificate) throw badRequest('no_certificate', 'این رویداد گواهی ندارد');
    if (e.status !== 'published') throw badRequest('event_not_published', 'رویداد منتشر نشده یا لغو شده است');
    if (!isOver(e) && !opts.beforeEnd) throw badRequest('event_not_ended', 'رویداد هنوز تمام نشده است');
    const s = await this.settings();
    const todo = rows.filter((r) => r.eligible && !r.certificateCode);
    const ids: bigint[] = [];
    let raced = 0;
    for (const r of todo) {
      const c = await this.prisma
        .$transaction(async (tx) =>
          tx.certificate.create({
            data: {
              code: await this.nextCode(tx, s.prefix),
              certType: 'attendance',
              userId: r.userId,
              eventId,
              recipientNameFa: `${r.user.firstNameFa} ${r.user.lastNameFa}`,
              recipientNameEn: r.user.firstNameEn && r.user.lastNameEn ? `${r.user.firstNameEn} ${r.user.lastNameEn}` : null,
              titleFa: e.titleFa,
              titleEn: e.titleEn,
              signerNameFa: s.signerNameFa,
              signerNameEn: s.signerNameEn,
              signerTitleFa: s.signerTitleFa,
              signerTitleEn: s.signerTitleEn,
              signatureUrl: s.signatureUrl,
              issuedBy: actor.id,
            },
          }),
        )
        // a second "issue" pressed at the same time got there first: that person has theirs
        .catch((e: unknown) => {
          if (alreadyIssued(e)) return null;
          throw e;
        });
      if (!c) {
        raced++;
        continue;
      }
      ids.push(c.id);
      await this.jobs.add('certificate.render', { id: c.id.toString() });
    }
    await this.audit.log({ actorId: actor.id, action: 'certificate.issue_event', entityType: 'events', entityId: eventId, details: { issued: ids.length } });
    return { issued: ids.length, alreadyHad: rows.filter((r) => r.certificateCode).length + raced, notEligible: rows.filter((r) => !r.eligible).length };
  }

  /** One person by hand (attendance not recorded, or a late correction): any confirmed registration, eligible or not. */
  async issueOne(actor: AuthUser, eventId: bigint, registrationId: bigint) {
    const e = await this.prisma.event.findUnique({ where: { id: eventId } });
    if (!e) throw notFound('event_not_found', 'رویداد پیدا نشد');
    if (!e.hasCertificate) throw badRequest('no_certificate', 'این رویداد گواهی ندارد');
    if (e.status !== 'published') throw badRequest('event_not_published', 'رویداد منتشر نشده یا لغو شده است');
    const r = await this.prisma.eventRegistration.findFirst({
      where: { id: registrationId, eventId },
      include: { user: { select: { firstNameFa: true, lastNameFa: true, firstNameEn: true, lastNameEn: true } } },
    });
    if (!r) throw notFound('registration_not_found', 'این ثبت‌نام پیدا نشد');
    if (r.status !== 'confirmed') throw badRequest('registration_not_confirmed', 'فقط برای ثبت‌نام قطعی گواهی صادر می‌شود');
    const had = await this.prisma.certificate.findFirst({ where: { eventId, userId: r.userId, revokedAt: null }, select: { code: true } });
    if (had) throw conflict('certificate_exists', `این شخص گواهی معتبر دارد: ${had.code}`);
    const s = await this.settings();
    const c = await this.prisma
      .$transaction(async (tx) =>
        tx.certificate.create({
          data: {
            code: await this.nextCode(tx, s.prefix),
            certType: 'attendance',
            userId: r.userId,
            eventId,
            recipientNameFa: `${r.user.firstNameFa} ${r.user.lastNameFa}`,
            recipientNameEn: r.user.firstNameEn && r.user.lastNameEn ? `${r.user.firstNameEn} ${r.user.lastNameEn}` : null,
            titleFa: e.titleFa,
            titleEn: e.titleEn,
            signerNameFa: s.signerNameFa,
            signerNameEn: s.signerNameEn,
            signerTitleFa: s.signerTitleFa,
            signerTitleEn: s.signerTitleEn,
            signatureUrl: s.signatureUrl,
            issuedBy: actor.id,
          },
        }),
      )
      .catch(async (e: unknown) => {
        if (!alreadyIssued(e)) throw e;
        const won = await this.prisma.certificate.findFirst({ where: { eventId, userId: r.userId, revokedAt: null }, select: { code: true } });
        throw conflict('certificate_exists', `این شخص گواهی معتبر دارد: ${won?.code ?? ''}`.trim());
      });
    await this.jobs.add('certificate.render', { id: c.id.toString() });
    await this.audit.log({
      actorId: actor.id,
      action: 'certificate.issue_one',
      entityType: 'certificates',
      entityId: c.id,
      details: { code: c.code, eventId: eventId.toString() },
    });
    return c;
  }

  /** Counts for the panel's tiles, and the number the next certificate will get. */
  async stats() {
    const monthAgo = new Date(Date.now() - 30 * 86_400_000);
    const [byType, revoked, recent, [{ last, called }]] = await Promise.all([
      this.prisma.certificate.groupBy({ by: ['certType'], where: { revokedAt: null }, _count: { _all: true } }),
      this.prisma.certificate.count({ where: { revokedAt: { not: null } } }),
      this.prisma.certificate.count({ where: { revokedAt: null, issuedAt: { gte: monthAgo } } }),
      this.prisma.$queryRaw<{ last: bigint; called: boolean }[]>`SELECT last_value AS last, is_called AS called FROM certificate_code_seq`,
    ]);
    const types = Object.fromEntries(byType.map((x) => [x.certType, x._count._all]));
    const s = await this.settings();
    return {
      valid: byType.reduce((a, x) => a + x._count._all, 0),
      attendance: types.attendance ?? 0,
      completion: types.completion ?? 0,
      legacy: types.legacy ?? 0,
      revoked,
      last30Days: recent,
      prefix: s.prefix,
      nextCode: `${s.prefix}${(called ? last + 1n : last).toString().padStart(6, '0')}`,
    };
  }

  /** Completion certificate for a finished course (called by enrollments; never twice per person/course). */
  async issueForCourse(userId: bigint, course: { id: bigint; titleFa: string; titleEn: string | null }, attemptId: bigint | null, score: number | null) {
    if (await this.prisma.certificate.findFirst({ where: { courseId: course.id, userId, revokedAt: null } })) return null;
    const [s, u] = await Promise.all([
      this.settings(),
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { firstNameFa: true, lastNameFa: true, firstNameEn: true, lastNameEn: true } }),
    ]);
    const c = await this.prisma
      .$transaction(async (tx) =>
        tx.certificate.create({
          data: {
            code: await this.nextCode(tx, s.prefix),
            certType: 'completion',
            userId,
            courseId: course.id,
            examAttemptId: attemptId,
            scorePercent: score,
            recipientNameFa: `${u.firstNameFa} ${u.lastNameFa}`,
            recipientNameEn: u.firstNameEn && u.lastNameEn ? `${u.firstNameEn} ${u.lastNameEn}` : null,
            titleFa: course.titleFa,
            titleEn: course.titleEn,
            signerNameFa: s.signerNameFa,
            signerNameEn: s.signerNameEn,
            signerTitleFa: s.signerTitleFa,
            signerTitleEn: s.signerTitleEn,
            signatureUrl: s.signatureUrl,
          },
        }),
      )
      .catch((e: unknown) => {
        if (alreadyIssued(e)) return null; // finished twice at the same moment: one certificate
        throw e;
      });
    if (!c) return null;
    await this.jobs.add('certificate.render', { id: c.id.toString() });
    return c;
  }

  /** Certificates from before the site (paper codes), optionally linked to an account. */
  async legacy(actor: AuthUser, d: LegacyCertificateDto) {
    if (!d.recipientNameFa && !d.recipientNameEn) throw badRequest('cert_names', 'نام دارنده (فارسی یا انگلیسی) لازم است');
    if (!d.titleFa && !d.titleEn) throw badRequest('cert_names', 'عنوان (فارسی یا انگلیسی) لازم است');
    const s = await this.settings();
    const c = await this.prisma.$transaction(async (tx) => {
      let code = d.code;
      if (code) {
        if (await tx.certificate.findUnique({ where: { code } })) throw conflict('code_taken', 'این کد قبلاً ثبت شده است');
        const n = Number(code.split('_')[1]);
        // keep the sequence ahead of imported numbers
        await tx.$executeRaw`SELECT setval('certificate_code_seq', GREATEST(${n}::bigint, (SELECT last_value FROM certificate_code_seq)))`;
      } else code = await this.nextCode(tx, s.prefix);
      return tx.certificate.create({
        data: {
          code,
          certType: 'legacy',
          userId: d.userId ?? null,
          recipientNameFa: d.recipientNameFa ?? null,
          recipientNameEn: d.recipientNameEn ?? null,
          titleFa: d.titleFa ?? null,
          titleEn: d.titleEn ?? null,
          scorePercent: d.scorePercent ?? null,
          issuedAt: d.issuedAt,
          pdfUrl: d.pdfUrl ?? null,
          issuedBy: actor.id,
        },
      });
    });
    await this.audit.log({ actorId: actor.id, action: 'certificate.legacy', entityType: 'certificates', entityId: c.id, details: { code: c.code } });
    return c;
  }

  private async fileFromUrl(url: string | null) {
    const k = this.storage.keyFromUrl(url);
    return k ? this.storage.get(k).catch(() => null) : null;
  }

  /** Template = background image + colours from settings, read at render time (old certificates re-render with it). */
  private async template() {
    const s = await this.settings();
    return { background: await this.fileFromUrl(s.backgroundUrl), colors: s.colors };
  }

  async render(id: bigint) {
    const c = await this.prisma.certificate.findUnique({ where: { id } });
    if (!c || c.revokedAt) return;
    const pdf = await renderCertificatePdf({ ...c, verifyUrl: this.verifyUrl(c.code), signature: await this.fileFromUrl(c.signatureUrl), ...(await this.template()) });
    const key = `certificates/${c.code}-${Date.now().toString(36)}.pdf`;
    await this.storage.put(key, pdf, 'application/pdf');
    const old = this.storage.keyFromUrl(c.pdfUrl);
    await this.prisma.certificate.update({ where: { id }, data: { pdfUrl: this.storage.url(key) } });
    if (old?.startsWith('certificates/')) await this.storage.remove(old).catch(() => undefined);
  }

  /** PNG with sample data and the current template/settings — for the "how will it look" button in the panel. */
  async preview(kind: 'attendance' | 'completion' = 'attendance') {
    const s = await this.settings();
    const v: CertificateView = {
      code: `${s.prefix}000000`,
      certType: kind,
      recipientNameFa: 'نام و نام خانوادگی',
      recipientNameEn: 'Full Name',
      titleFa: kind === 'completion' ? 'نام دوره' : 'نام رویداد',
      titleEn: kind === 'completion' ? 'Course title' : 'Event title',
      scorePercent: kind === 'completion' ? 92 : null,
      signerNameFa: s.signerNameFa,
      signerNameEn: s.signerNameEn,
      signerTitleFa: s.signerTitleFa,
      signerTitleEn: s.signerTitleEn,
      issuedAt: new Date(),
      verifyUrl: this.verifyUrl(`${s.prefix}000000`),
      signature: await this.fileFromUrl(s.signatureUrl),
      ...(await this.template()),
    };
    return renderCertificatePng(v);
  }

  /** Re-renders every valid certificate (after a template change). Runs in the background. */
  async rerenderAll() {
    const ids = await this.prisma.certificate.findMany({ where: { revokedAt: null, certType: { not: 'legacy' } }, select: { id: true } });
    for (const { id } of ids) await this.jobs.add('certificate.render', { id: id.toString() });
    return { queued: ids.length };
  }

  verifyUrl(code: string) {
    return `${this.cfg.get('APP_URL').replace(/\/$/, '')}/certificates/${code}`;
  }

  /** Public check for an employer or anyone holding the paper: is this code real? */
  async verify(code: string) {
    const c = await this.prisma.certificate.findUnique({ where: { code: code.trim().toUpperCase() } });
    if (!c) throw notFound('certificate_not_found', 'گواهی با این کد پیدا نشد');
    return {
      code: c.code,
      valid: !c.revokedAt,
      certType: c.certType,
      recipientNameFa: c.recipientNameFa,
      recipientNameEn: c.recipientNameEn,
      titleFa: c.titleFa,
      titleEn: c.titleEn,
      scorePercent: c.scorePercent,
      issuedAt: c.issuedAt,
      revokedAt: c.revokedAt,
      pdfUrl: c.revokedAt ? null : c.pdfUrl,
    };
  }

  /** Admin search: code / recipient name, type, valid or revoked, one event. */
  async list(q: CertificatesQuery) {
    const and: Prisma.CertificateWhereInput[] = [];
    if (q.q)
      and.push({
        OR: [{ code: { contains: q.q.trim().toUpperCase() } }, { recipientNameFa: { contains: q.q.trim() } }, { recipientNameEn: { contains: q.q.trim(), mode: 'insensitive' } }],
      });
    if (q.type) and.push({ certType: q.type });
    if (q.status) and.push({ revokedAt: q.status === 'valid' ? null : { not: null } });
    if (q.eventId) and.push({ eventId: q.eventId });
    const where: Prisma.CertificateWhereInput = { AND: and };
    const [items, total] = await Promise.all([
      this.prisma.certificate.findMany({
        where,
        orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }],
        ...pageArgs(q),
        include: { event: { select: { id: true, titleFa: true } }, course: { select: { id: true, titleFa: true } } },
      }),
      this.prisma.certificate.count({ where }),
    ]);
    return paged(items, total, q);
  }

  /** Render one again now and return where its PDF is. */
  async rerender(id: bigint) {
    await this.render(id);
    return this.prisma.certificate.findUniqueOrThrow({ where: { id }, select: { code: true, pdfUrl: true } });
  }

  mine(userId: bigint) {
    return this.prisma.certificate.findMany({
      where: { userId, revokedAt: null },
      orderBy: { issuedAt: 'desc' },
      select: { id: true, code: true, certType: true, titleFa: true, titleEn: true, scorePercent: true, issuedAt: true, pdfUrl: true, eventId: true, courseId: true },
    });
  }

  async revoke(actor: AuthUser, id: bigint, reason: string) {
    const r = await this.prisma.certificate.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date(), revokeReason: reason } });
    if (!r.count) throw notFound();
    await this.audit.log({ actorId: actor.id, action: 'certificate.revoke', entityType: 'certificates', entityId: id, details: { reason } });
    return { ok: true };
  }
}
