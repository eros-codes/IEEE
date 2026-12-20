import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { pageArgs, paged } from '../common/dto/common.dto';
import { badRequest, conflict, notFound } from '../common/errors';
import { SmsService } from '../notify/sms.service';
import { PrismaService } from '../prisma/prisma.service';
import { ProtectedFiles } from '../storage/protected-files';
import { ArticleDto, ArticleIssueDto, ArticleQuery, ArticleStatusDto } from './articles.dto';

/** Still with the editors (counted against the limit; the author may withdraw it). */
const OPEN = ['received', 'reviewing', 'revision'];
/** How many open articles one person may have at a time. */
export const MAX_OPEN_ARTICLES = 3;
const LABEL: Record<string, string> = { reviewing: 'در حال داوری', revision: 'نیازمند اصلاح', accepted: 'پذیرفته شد', rejected: 'پذیرفته نشد' };

const MINE = {
  id: true,
  titleFa: true,
  authors: true,
  abstractFa: true,
  keywords: true,
  fileUrl: true,
  fileName: true,
  fileSize: true,
  status: true,
  editorNote: true,
  createdAt: true,
  updatedAt: true,
  reviewedAt: true,
  issue: { select: { slug: true, issueNumber: true, titleFa: true, publication: { select: { slug: true, nameFa: true } } } },
} as const;

/**
 * Articles any signed-in user sends to the publication: PDF or Word (.docx), private (only the author and people with
 * articles.review open the file). The editors move it along (reviewing / revision / accepted / rejected, the author
 * gets an SMS each time); a revision lets the author send a new version; an accepted article is placed in an issue
 * and listed on that issue's page.
 */
@Injectable()
export class ArticlesService {
  constructor(
    private prisma: PrismaService,
    private files: ProtectedFiles,
    private audit: AuditService,
    private sms: SmsService,
  ) {}

  // ───────── the author ─────────
  mine(userId: bigint) {
    return this.prisma.articleSubmission.findMany({ where: { userId, status: { not: 'withdrawn' } }, orderBy: { createdAt: 'desc' }, select: MINE });
  }

  private async size(d: ArticleDto, userId: bigint) {
    if (!this.files.ownedBy(d.fileUrl, userId, 'article')) throw badRequest('bad_file', 'فایل مقاله را دوباره بارگذاری کنید');
    const ref = this.files.parse(d.fileUrl)!;
    const body = await this.files.read(ref);
    if (!body) throw badRequest('bad_file', 'فایل مقاله را دوباره بارگذاری کنید');
    return body.length;
  }

  async submit(u: AuthUser, d: ArticleDto) {
    const open = await this.prisma.articleSubmission.count({ where: { userId: u.id, status: { in: OPEN } } });
    if (open >= MAX_OPEN_ARTICLES) throw conflict('too_many_articles', `حداکثر ${MAX_OPEN_ARTICLES.toLocaleString('fa-IR')} مقالهٔ در حال بررسی می‌توانید داشته باشید`);
    if (await this.prisma.articleSubmission.count({ where: { fileUrl: d.fileUrl } })) throw conflict('file_used', 'این فایل قبلاً فرستاده شده است');
    const fileSize = await this.size(d, u.id);
    const a = await this.prisma.articleSubmission.create({
      data: { userId: u.id, titleFa: d.titleFa, authors: d.authors, abstractFa: d.abstractFa, keywords: d.keywords || null, fileUrl: d.fileUrl, fileName: d.fileName, fileSize },
      select: MINE,
    });
    return a;
  }

  /** A new version, while it is waiting (received) or was sent back for revision: it goes back to the editors. */
  async update(u: AuthUser, id: bigint, d: ArticleDto) {
    const a = await this.prisma.articleSubmission.findFirst({ where: { id, userId: u.id } });
    if (!a || a.status === 'withdrawn') throw notFound('article_not_found', 'مقاله پیدا نشد');
    if (a.status !== 'received' && a.status !== 'revision') throw conflict('article_locked', 'این مقاله در حال داوری است و تغییر نمی‌کند');
    const fileSize = d.fileUrl === a.fileUrl ? a.fileSize : await this.size(d, u.id);
    if (d.fileUrl !== a.fileUrl && (await this.prisma.articleSubmission.count({ where: { fileUrl: d.fileUrl } }))) throw conflict('file_used', 'این فایل قبلاً فرستاده شده است');
    return this.prisma.articleSubmission.update({
      where: { id },
      data: {
        titleFa: d.titleFa,
        authors: d.authors,
        abstractFa: d.abstractFa,
        keywords: d.keywords || null,
        fileUrl: d.fileUrl,
        fileName: d.fileName,
        fileSize,
        status: 'received',
      },
      select: MINE,
    });
  }

  async withdraw(u: AuthUser, id: bigint) {
    const r = await this.prisma.articleSubmission.updateMany({ where: { id, userId: u.id, status: { in: OPEN } }, data: { status: 'withdrawn' } });
    if (!r.count) throw notFound('article_not_found', 'مقاله‌ای برای انصراف پیدا نشد');
    return { ok: true };
  }

  // ───────── the editors ─────────
  async list(q: ArticleQuery) {
    const where = q.status ? { status: q.status } : { status: { not: 'withdrawn' } };
    const [items, total] = await Promise.all([
      this.prisma.articleSubmission.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...pageArgs(q),
        select: { ...MINE, abstractFa: false, user: { select: { id: true, firstNameFa: true, lastNameFa: true, phone: true } } },
      }),
      this.prisma.articleSubmission.count({ where }),
    ]);
    return paged(items, total, q);
  }

  async one(id: bigint) {
    const a = await this.prisma.articleSubmission.findUnique({
      where: { id },
      select: {
        ...MINE,
        issueId: true,
        user: { select: { id: true, firstNameFa: true, lastNameFa: true, phone: true, email: true } },
        reviewedBy2: { select: { firstNameFa: true, lastNameFa: true } },
      },
    });
    if (!a) throw notFound('article_not_found', 'مقاله پیدا نشد');
    return a;
  }

  async setStatus(me: AuthUser, id: bigint, d: ArticleStatusDto) {
    const a = await this.prisma.articleSubmission.findUnique({ where: { id }, include: { user: { select: { phone: true, firstNameFa: true } } } });
    if (!a || a.status === 'withdrawn') throw notFound('article_not_found', 'مقاله پیدا نشد');
    if ((d.status === 'revision' || d.status === 'rejected') && !d.note) throw badRequest('note_required', 'برای اصلاح یا رد، توضیح برای نویسنده لازم است');
    if (d.status === a.status && (d.note ?? null) === a.editorNote) return this.one(id);
    await this.prisma.articleSubmission.update({
      where: { id },
      data: { status: d.status, editorNote: d.note || null, reviewedBy: me.id, reviewedAt: new Date(), ...(d.status !== 'accepted' ? { issueId: null } : {}) },
    });
    await this.audit.log({ actorId: me.id, action: `article.${d.status}`, entityType: 'article_submissions', entityId: id });
    if (d.status !== a.status) {
      const title = a.titleFa.length > 60 ? `${a.titleFa.slice(0, 57)}…` : a.titleFa;
      await this.sms.notify(a.user.phone, `${a.user.firstNameFa} گرامی، وضعیت مقالهٔ «${title}» در نشریهٔ IEEE دانشگاه تبریز: ${LABEL[d.status]}. جزئیات در پنل کاربری › مقاله‌ها.`);
    }
    return this.one(id);
  }

  /** Place an accepted article in an issue (or take it out). */
  async setIssue(me: AuthUser, id: bigint, d: ArticleIssueDto) {
    const a = await this.prisma.articleSubmission.findUnique({ where: { id } });
    if (!a) throw notFound('article_not_found', 'مقاله پیدا نشد');
    if (d.issueId && a.status !== 'accepted') throw badRequest('not_accepted', 'فقط مقالهٔ پذیرفته‌شده در شماره قرار می‌گیرد');
    if (d.issueId && !(await this.prisma.publicationIssue.count({ where: { id: d.issueId } }))) throw notFound('issue_not_found', 'شماره پیدا نشد');
    await this.prisma.articleSubmission.update({ where: { id }, data: { issueId: d.issueId ?? null } });
    await this.audit.log({ actorId: me.id, action: 'article.issue', entityType: 'article_submissions', entityId: id, details: { issueId: d.issueId?.toString() ?? null } });
    return this.one(id);
  }
}
