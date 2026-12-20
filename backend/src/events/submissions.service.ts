import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { badRequest, conflict, notFound } from '../common/errors';
import { SmsService } from '../notify/sms.service';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProtectedFiles } from '../storage/protected-files';
import { EventAccess } from './event-access.service';
import type { ReviewSubmissionDto, SubmissionDto } from './events.dto';

/** Calls for papers / posters: what participants send, and the organizers' review. */
@Injectable()
export class SubmissionsService {
  constructor(
    private prisma: PrismaService,
    private access: EventAccess,
    private audit: AuditService,
    private sms: SmsService,
    private files: ProtectedFiles,
  ) {}

  /** What a participant sees of their own submission (not who reviewed it: that's the staff's business). */
  private static readonly OWN = {
    id: true,
    title: true,
    authors: true,
    abstract: true,
    fileUrl: true,
    status: true,
    reviewNote: true,
    reviewedAt: true,
    createdAt: true,
  } satisfies Prisma.EventSubmissionSelect;

  /** A submission may only carry a file this same user uploaded as a submission. */
  private ownFile(u: AuthUser, url?: string | null) {
    if (url && !this.files.ownedBy(url, u.id, 'submission')) throw badRequest('bad_file', 'فایل را از طریق آپلود سایت بفرستید');
  }

  async submit(u: AuthUser, slug: string, d: SubmissionDto) {
    const e = await this.prisma.event.findFirst({ where: { slug, status: 'published', archivedAt: null } });
    if (!e) throw notFound('event_not_found', 'رویداد پیدا نشد');
    if (!e.submissionsCloseAt) throw badRequest('no_call', 'این رویداد فراخوان ندارد');
    if (e.submissionsCloseAt <= new Date()) throw badRequest('call_closed', 'مهلت ارسال تمام شده است');
    this.ownFile(u, d.fileUrl);
    return this.prisma.$transaction(async (tx) => {
      // one live submission per person and event: a double click mustn't send two (namespace 3 = submissions)
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(3, ${Number(u.id)}::int)`;
      if (await tx.eventSubmission.findFirst({ where: { eventId: e.id, userId: u.id, status: { not: 'withdrawn' } } }))
        throw conflict('already_submitted', 'قبلاً اثری فرستاده‌اید؛ همان را ویرایش کنید');
      return tx.eventSubmission.create({
        data: { eventId: e.id, userId: u.id, title: d.title, authors: d.authors ?? null, abstract: d.abstract, fileUrl: d.fileUrl ?? null },
        select: SubmissionsService.OWN,
      });
    });
  }

  mine(userId: bigint) {
    return this.prisma.eventSubmission.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { ...SubmissionsService.OWN, event: { select: { slug: true, titleFa: true, submissionsCloseAt: true } } },
    });
  }

  async edit(u: AuthUser, id: bigint, d: SubmissionDto) {
    const s = await this.prisma.eventSubmission.findFirst({ where: { id, userId: u.id }, include: { event: true } });
    if (!s) throw notFound();
    if (s.status !== 'submitted') throw badRequest('not_editable', 'فقط اثرِ در حال بررسی ویرایش می‌شود');
    if (!s.event.submissionsCloseAt || s.event.submissionsCloseAt <= new Date()) throw badRequest('call_closed', 'مهلت ارسال تمام شده است');
    if (d.fileUrl !== s.fileUrl) this.ownFile(u, d.fileUrl); // keeping the file already attached is fine
    return this.prisma.eventSubmission.update({
      where: { id },
      data: { title: d.title, authors: d.authors ?? null, abstract: d.abstract, fileUrl: d.fileUrl ?? null },
      select: SubmissionsService.OWN,
    });
  }

  async withdraw(u: AuthUser, id: bigint) {
    const r = await this.prisma.eventSubmission.updateMany({ where: { id, userId: u.id, status: { in: ['submitted', 'accepted'] } }, data: { status: 'withdrawn' } });
    if (!r.count) throw notFound();
    return { ok: true };
  }

  async list(u: AuthUser, eventId: bigint, status?: string) {
    await this.access.assertManage(u, eventId);
    return this.prisma.eventSubmission.findMany({
      where: { eventId, status },
      orderBy: { createdAt: 'asc' },
      include: { user: { select: { id: true, firstNameFa: true, lastNameFa: true, phone: true, email: true } }, reviewedBy2: { select: { firstNameFa: true, lastNameFa: true } } },
    });
  }

  async review(u: AuthUser, id: bigint, d: ReviewSubmissionDto) {
    const s = await this.prisma.eventSubmission.findUnique({ where: { id }, include: { user: { select: { phone: true } }, event: { select: { titleFa: true } } } });
    if (!s) throw notFound();
    await this.access.assertManage(u, s.eventId);
    // conditional: a withdrawal at the same moment wins (the author took it back), it isn't turned into a decision
    const r = await this.prisma.eventSubmission.updateMany({
      where: { id, status: { not: 'withdrawn' } },
      data: { status: d.status, reviewNote: d.reviewNote ?? null, reviewedBy: u.id, reviewedAt: new Date() },
    });
    if (!r.count) throw badRequest('withdrawn', 'این اثر پس گرفته شده است');
    await this.sms.notify(
      s.user.phone,
      d.status === 'accepted' ? `اثر شما «${s.title}» برای «${s.event.titleFa}» پذیرفته شد.` : `اثر شما «${s.title}» برای «${s.event.titleFa}» پذیرفته نشد. جزئیات در پنل کاربری.`,
    );
    await this.audit.log({ actorId: u.id, action: `submission.${d.status}`, entityType: 'event_submissions', entityId: id });
    return { ok: true };
  }
}
