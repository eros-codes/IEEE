import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { badRequest, conflict, notFound } from '../common/errors';
import { tehranToday } from '../common/utils/date';
import { uniqueSlug } from '../common/utils/slug';
import { PrismaService } from '../prisma/prisma.service';
import { EpisodeDto, IssueDto, LINK_KEYS, PublicationDto } from './publications.dto';

/** Today in Tehran (an issue published at 01:00 is dated today, not yesterday as with the UTC date). */
export const today = (now = new Date()) => tehranToday(now);
/** Published issues and episodes are visible once their date has come (no date = visible). publishedAt is a calendar
 * day, so it is compared with today's date in Tehran, not with the clock. */
export const live = () => ({ status: 'published', OR: [{ publishedAt: null }, { publishedAt: { lte: today() } }] });

export function cleanLinks(l: Record<string, string> | null | undefined) {
  if (!l) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(l)) {
    if (!LINK_KEYS.includes(k)) throw badRequest('bad_link_key', `کلید لینک «${k}» مجاز نیست`);
    if (typeof v !== 'string' || !/^https?:\/\/\S+$/.test(v) || v.length > 500) throw badRequest('bad_link', `لینک ${k} معتبر نیست`);
    out[k] = v;
  }
  return JSON.stringify(out);
}
export const parseLinks = (s: string | null) => {
  try {
    return s ? (JSON.parse(s) as Record<string, string>) : {};
  } catch {
    return {};
  }
};

@Injectable()
export class PublicPublicationsService {
  constructor(private prisma: PrismaService) {}

  /** Counts a download of an issue; the controller redirects to the PDF it returns. */
  async download(slug: string) {
    const i = await this.prisma.publicationIssue.findFirst({ where: { slug, ...live() }, select: { id: true, pdfUrl: true } });
    if (!i) throw notFound('issue_not_found', 'شماره پیدا نشد');
    await this.prisma.publicationIssue.update({ where: { id: i.id }, data: { downloadCount: { increment: 1 } } });
    return i.pdfUrl;
  }

  async list(type?: string) {
    const rows = await this.prisma.publication.findMany({
      where: { pubType: type === 'magazine' || type === 'podcast' ? type : undefined },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      include: { _count: { select: { publicationIssues: { where: live() }, podcastEpisodes: { where: live() } } } },
    });
    return rows.map(({ _count, externalLinks, ...p }) => ({
      ...p,
      externalLinks: parseLinks(externalLinks),
      itemCount: p.pubType === 'magazine' ? _count.publicationIssues : _count.podcastEpisodes,
    }));
  }

  async one(slug: string) {
    const p = await this.prisma.publication.findUnique({ where: { slug } });
    if (!p) throw notFound('publication_not_found', 'نشریه پیدا نشد');
    const items =
      p.pubType === 'magazine'
        ? await this.prisma.publicationIssue.findMany({ where: { publicationId: p.id, ...live() }, orderBy: { issueNumber: 'desc' } })
        : await this.prisma.podcastEpisode.findMany({ where: { publicationId: p.id, ...live() }, orderBy: [{ episodeNumber: 'desc' }] });
    return { ...p, externalLinks: parseLinks(p.externalLinks), items };
  }

  async issue(slug: string) {
    const i = await this.prisma.publicationIssue.findFirst({
      where: { slug, ...live() },
      include: {
        publication: { select: { slug: true, nameFa: true, nameEn: true } },
        // accepted articles placed in this issue (title and authors only)
        articles: { where: { status: 'accepted' }, orderBy: { id: 'asc' }, select: { id: true, titleFa: true, authors: true } },
      },
    });
    if (!i) throw notFound('issue_not_found', 'شماره پیدا نشد');
    const [prev, next] = await Promise.all([
      this.prisma.publicationIssue.findFirst({
        where: { publicationId: i.publicationId, issueNumber: { lt: i.issueNumber }, ...live() },
        orderBy: { issueNumber: 'desc' },
        select: { slug: true, issueNumber: true, titleFa: true },
      }),
      this.prisma.publicationIssue.findFirst({
        where: { publicationId: i.publicationId, issueNumber: { gt: i.issueNumber }, ...live() },
        orderBy: { issueNumber: 'asc' },
        select: { slug: true, issueNumber: true, titleFa: true },
      }),
    ]);
    return { ...i, prev, next };
  }

  async episode(slug: string) {
    const e = await this.prisma.podcastEpisode.findFirst({
      where: { slug, ...live() },
      include: { publication: { select: { slug: true, nameFa: true, nameEn: true, externalLinks: true } } },
    });
    if (!e) throw notFound('episode_not_found', 'قسمت پیدا نشد');
    return { ...e, publication: { ...e.publication, externalLinks: parseLinks(e.publication.externalLinks) } };
  }

  /** The player calls this once when playback starts. */
  async play(slug: string) {
    const r = await this.prisma.podcastEpisode.updateMany({ where: { slug, ...live() }, data: { playCount: { increment: 1 } } });
    if (!r.count) throw notFound('episode_not_found', 'قسمت پیدا نشد');
    return { ok: true };
  }
}

@Injectable()
export class AdminPublicationsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  public slugFor<T extends { slug?: string }>(d: T, base: string, model: 'publication' | 'publicationIssue' | 'podcastEpisode') {
    if (d.slug) return Promise.resolve(d.slug);
    const taken = async (s: string) => !!(await (this.prisma[model] as unknown as { findUnique(a: object): Promise<unknown> }).findUnique({ where: { slug: s } }));
    return uniqueSlug(base, taken, model === 'publication' ? 'publication' : 'item');
  }

  async list() {
    const rows = await this.prisma.publication.findMany({
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      include: { _count: { select: { publicationIssues: true, podcastEpisodes: true } } },
    });
    return rows.map((p) => ({ ...p, externalLinks: parseLinks(p.externalLinks) }));
  }

  async create(me: AuthUser, d: PublicationDto) {
    const p = await this.prisma.publication.create({
      data: { ...d, slug: await this.slugFor(d, d.nameEn || d.nameFa, 'publication'), externalLinks: cleanLinks(d.externalLinks) },
    });
    await this.audit.log({ actorId: me.id, action: 'publication.create', entityType: 'publications', entityId: p.id });
    return { ...p, externalLinks: parseLinks(p.externalLinks) };
  }

  async update(me: AuthUser, id: bigint, d: PublicationDto) {
    const cur = await this.prisma.publication.findUnique({ where: { id }, include: { _count: { select: { publicationIssues: true, podcastEpisodes: true } } } });
    if (!cur) throw notFound();
    if (d.pubType !== cur.pubType && (cur._count.publicationIssues || cur._count.podcastEpisodes)) throw badRequest('publication_in_use', 'نشریه محتوا دارد؛ نوعش عوض نمی‌شود');
    const p = await this.prisma.publication.update({
      where: { id },
      data: { ...d, slug: d.slug ?? cur.slug, externalLinks: d.externalLinks === undefined ? undefined : cleanLinks(d.externalLinks) },
    });
    await this.audit.log({ actorId: me.id, action: 'publication.update', entityType: 'publications', entityId: id });
    return { ...p, externalLinks: parseLinks(p.externalLinks) };
  }

  async remove(me: AuthUser, id: bigint) {
    const cur = await this.prisma.publication.findUnique({ where: { id }, include: { _count: { select: { publicationIssues: true, podcastEpisodes: true } } } });
    if (!cur) throw notFound();
    if (cur._count.publicationIssues || cur._count.podcastEpisodes)
      throw badRequest('publication_in_use', cur.pubType === 'magazine' ? 'اول شماره‌های این نشریه را حذف کنید' : 'اول قسمت‌های این پادکست را حذف کنید');
    await this.prisma.publication.delete({ where: { id } });
    await this.audit.log({ actorId: me.id, action: 'publication.delete', entityType: 'publications', entityId: id });
    return { ok: true };
  }

  public async pubOfType(id: bigint, type: 'magazine' | 'podcast') {
    const p = await this.prisma.publication.findUnique({ where: { id } });
    if (!p) throw badRequest('unknown_publication', 'نشریه پیدا نشد');
    if (p.pubType !== type) throw badRequest('publication_type', type === 'magazine' ? 'این نشریه مجله نیست' : 'این نشریه پادکست نیست');
    return p;
  }

  public async numberFree(kind: 'issue' | 'episode', publicationId: bigint, n: number, except?: bigint) {
    const where = { publicationId, ...(except ? { NOT: { id: except } } : {}) };
    const taken =
      kind === 'issue'
        ? await this.prisma.publicationIssue.findFirst({ where: { ...where, issueNumber: n }, select: { id: true } })
        : await this.prisma.podcastEpisode.findFirst({ where: { ...where, episodeNumber: n }, select: { id: true } });
    if (taken) throw conflict('number_taken', kind === 'issue' ? `شمارهٔ ${n.toLocaleString('fa-IR')} قبلاً ثبت شده است` : `قسمت ${n.toLocaleString('fa-IR')} قبلاً ثبت شده است`);
  }

  issues(id: bigint) {
    return this.prisma.publicationIssue.findMany({ where: { publicationId: id }, orderBy: { issueNumber: 'desc' } });
  }

  async addIssue(me: AuthUser, d: IssueDto) {
    const p = await this.pubOfType(d.publicationId, 'magazine');
    await this.numberFree('issue', d.publicationId, d.issueNumber);
    const status = d.status ?? 'draft';
    const i = await this.prisma.publicationIssue.create({
      data: {
        ...d,
        status,
        slug: await this.slugFor(d, `${p.nameEn || p.nameFa} ${d.issueNumber}`, 'publicationIssue'),
        publishedAt: d.publishedAt ?? (status === 'published' ? today() : null),
      },
    });
    await this.audit.log({ actorId: me.id, action: 'issue.create', entityType: 'publication_issues', entityId: i.id, details: { status } });
    return i;
  }

  async editIssue(me: AuthUser, id: bigint, d: IssueDto) {
    const cur = await this.prisma.publicationIssue.findUnique({ where: { id } });
    if (!cur) throw notFound();
    if (d.publicationId !== cur.publicationId) await this.pubOfType(d.publicationId, 'magazine');
    await this.numberFree('issue', d.publicationId, d.issueNumber, id);
    const status = d.status ?? cur.status;
    const i = await this.prisma.publicationIssue.update({
      where: { id },
      data: { ...d, status, slug: d.slug ?? cur.slug, publishedAt: d.publishedAt ?? cur.publishedAt ?? (status === 'published' ? today() : null) },
    });
    if (status !== cur.status) await this.audit.log({ actorId: me.id, action: `issue.${status}`, entityType: 'publication_issues', entityId: id });
    return i;
  }

  async delIssue(me: AuthUser, id: bigint) {
    await this.prisma.publicationIssue.delete({ where: { id } });
    await this.audit.log({ actorId: me.id, action: 'issue.delete', entityType: 'publication_issues', entityId: id });
    return { ok: true };
  }

  episodes(id: bigint) {
    return this.prisma.podcastEpisode.findMany({ where: { publicationId: id }, orderBy: { episodeNumber: 'desc' } });
  }

  async addEpisode(me: AuthUser, d: EpisodeDto) {
    const p = await this.pubOfType(d.publicationId, 'podcast');
    await this.numberFree('episode', d.publicationId, d.episodeNumber);
    const status = d.status ?? 'draft';
    const e = await this.prisma.podcastEpisode.create({
      data: {
        ...d,
        status,
        slug: await this.slugFor(d, `${p.nameEn || p.nameFa} ${d.episodeNumber}`, 'podcastEpisode'),
        publishedAt: d.publishedAt ?? (status === 'published' ? today() : null),
      },
    });
    await this.audit.log({ actorId: me.id, action: 'episode.create', entityType: 'podcast_episodes', entityId: e.id, details: { status } });
    return e;
  }

  async editEpisode(me: AuthUser, id: bigint, d: EpisodeDto) {
    const cur = await this.prisma.podcastEpisode.findUnique({ where: { id } });
    if (!cur) throw notFound();
    if (d.publicationId !== cur.publicationId) await this.pubOfType(d.publicationId, 'podcast');
    await this.numberFree('episode', d.publicationId, d.episodeNumber, id);
    const status = d.status ?? cur.status;
    const e = await this.prisma.podcastEpisode.update({
      where: { id },
      data: { ...d, status, slug: d.slug ?? cur.slug, publishedAt: d.publishedAt ?? cur.publishedAt ?? (status === 'published' ? today() : null) },
    });
    if (status !== cur.status) await this.audit.log({ actorId: me.id, action: `episode.${status}`, entityType: 'podcast_episodes', entityId: id });
    return e;
  }

  async delEpisode(me: AuthUser, id: bigint) {
    await this.prisma.podcastEpisode.delete({ where: { id } });
    await this.audit.log({ actorId: me.id, action: 'episode.delete', entityType: 'podcast_episodes', entityId: id });
    return { ok: true };
  }
}
