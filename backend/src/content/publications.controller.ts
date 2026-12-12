import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import { IsDate, IsIn, IsInt, IsObject, IsOptional, IsBoolean, Max, Min } from 'class-validator';
import type { Response } from 'express';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequirePermission } from '../common/decorators/auth.decorators';
import { BigIntField } from '../common/dto/common.dto';
import { OptSlug, OptText, OptUrl, ReqUrl, Text } from '../common/dto/fields';
import { badRequest, conflict, notFound } from '../common/errors';
import { ParseBigIntPipe } from '../common/pipes';
import { uniqueSlug } from '../common/utils/slug';
import { PrismaService } from '../prisma/prisma.service';

const STATUS = ['draft', 'published'] as const;
const LINK_KEYS = ['castbox', 'spotify', 'apple', 'telegram', 'instagram', 'youtube', 'aparat', 'website'];

class PublicationDto {
  @ApiProperty({ enum: ['magazine', 'podcast'] }) @IsIn(['magazine', 'podcast']) pubType: 'magazine' | 'podcast';
  @ApiPropertyOptional() @OptSlug() slug?: string;
  @ApiProperty() @Text(2, 200) nameFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(200) nameEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) descriptionFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) descriptionEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() coverUrl?: string | null;
  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: { type: 'string' },
    nullable: true,
    example: { castbox: 'https://…', telegram: 'https://t.me/…' },
    description: `keys: ${LINK_KEYS.join(', ')}`,
  })
  @IsOptional()
  @IsObject()
  externalLinks?: Record<string, string> | null;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
}
class IssueDto {
  @ApiProperty({ type: String }) @BigIntField() publicationId: bigint;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) @Max(100000) issueNumber: number;
  @ApiPropertyOptional() @OptSlug() slug?: string;
  @ApiProperty() @Text(2, 300) titleFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) descriptionFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) descriptionEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() coverUrl?: string | null;
  @ApiProperty({ description: 'from POST /admin/uploads/pdf' }) @ReqUrl() pdfUrl: string;
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) pageCount?: number | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date' }) @IsOptional() @Type(() => Date) @IsDate() publishedAt?: Date | null;
  @ApiPropertyOptional({ enum: STATUS }) @IsOptional() @IsIn(STATUS) status?: 'draft' | 'published';
}
class EpisodeDto {
  @ApiProperty({ type: String }) @BigIntField() publicationId: bigint;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) @Max(100000) episodeNumber: number;
  @ApiPropertyOptional({ description: 'ویژه‌نامه' }) @IsOptional() @IsBoolean() isSpecial?: boolean;
  @ApiPropertyOptional() @OptSlug() slug?: string;
  @ApiProperty() @Text(2, 300) titleFa: string;
  @ApiPropertyOptional({ nullable: true }) @OptText(300) titleEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) descriptionFa?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(5000) descriptionEn?: string | null;
  @ApiPropertyOptional({ nullable: true }) @OptUrl() coverUrl?: string | null;
  @ApiProperty({ description: 'from POST /admin/uploads/audio' }) @ReqUrl() audioUrl: string;
  @ApiPropertyOptional({ type: Number, nullable: true }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) durationSeconds?: number | null;
  @ApiPropertyOptional({ nullable: true }) @OptText(500) guests?: string | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date' }) @IsOptional() @Type(() => Date) @IsDate() publishedAt?: Date | null;
  @ApiPropertyOptional({ enum: STATUS }) @IsOptional() @IsIn(STATUS) status?: 'draft' | 'published';
}

const parseLinks = (s: string | null) => {
  try {
    return s ? (JSON.parse(s) as Record<string, string>) : {};
  } catch {
    return {};
  }
};
function cleanLinks(l: Record<string, string> | null | undefined) {
  if (!l) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(l)) {
    if (!LINK_KEYS.includes(k)) throw badRequest('bad_link_key', `کلید لینک «${k}» مجاز نیست`);
    if (typeof v !== 'string' || !/^https?:\/\/\S+$/.test(v) || v.length > 500) throw badRequest('bad_link', `لینک ${k} معتبر نیست`);
    out[k] = v;
  }
  return JSON.stringify(out);
}
const today = () => new Date(new Date().toISOString().slice(0, 10));
/** Published items are visible once their date has come (no date = visible). */
const live = () => ({ status: 'published', OR: [{ publishedAt: null }, { publishedAt: { lte: new Date() } }] });

@ApiTags('publications (magazine & podcast)')
@Public()
@Controller()
export class PublicPublicationsController {
  constructor(private prisma: PrismaService) {}

  @Get('publications') async list(@Query('type') type?: string) {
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

  @Get('publications/:slug') async one(@Param('slug') slug: string) {
    const p = await this.prisma.publication.findUnique({ where: { slug } });
    if (!p) throw notFound('publication_not_found', 'نشریه پیدا نشد');
    const items =
      p.pubType === 'magazine'
        ? await this.prisma.publicationIssue.findMany({ where: { publicationId: p.id, ...live() }, orderBy: { issueNumber: 'desc' } })
        : await this.prisma.podcastEpisode.findMany({ where: { publicationId: p.id, ...live() }, orderBy: [{ episodeNumber: 'desc' }] });
    return { ...p, externalLinks: parseLinks(p.externalLinks), items };
  }

  @Get('issues/:slug') async issue(@Param('slug') slug: string) {
    const i = await this.prisma.publicationIssue.findFirst({ where: { slug, ...live() }, include: { publication: { select: { slug: true, nameFa: true, nameEn: true } } } });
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

  /** Counts the download, then redirects to the PDF. Link the download button here, not to pdf_url. */
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('issues/:slug/download')
  async download(@Param('slug') slug: string, @Res() res: Response) {
    const i = await this.prisma.publicationIssue.findFirst({ where: { slug, ...live() }, select: { id: true, pdfUrl: true } });
    if (!i) throw notFound('issue_not_found', 'شماره پیدا نشد');
    await this.prisma.publicationIssue.update({ where: { id: i.id }, data: { downloadCount: { increment: 1 } } });
    res.redirect(302, i.pdfUrl);
  }

  @Get('episodes/:slug') async episode(@Param('slug') slug: string) {
    const e = await this.prisma.podcastEpisode.findFirst({
      where: { slug, ...live() },
      include: { publication: { select: { slug: true, nameFa: true, nameEn: true, externalLinks: true } } },
    });
    if (!e) throw notFound('episode_not_found', 'قسمت پیدا نشد');
    return { ...e, publication: { ...e.publication, externalLinks: parseLinks(e.publication.externalLinks) } };
  }

  /** The player calls this once when playback starts. */
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('episodes/:slug/play')
  @HttpCode(200)
  async play(@Param('slug') slug: string) {
    const r = await this.prisma.podcastEpisode.updateMany({ where: { slug, ...live() }, data: { playCount: { increment: 1 } } });
    if (!r.count) throw notFound('episode_not_found', 'قسمت پیدا نشد');
    return { ok: true };
  }
}

@ApiTags('admin · publications')
@RequirePermission('content.manage')
@Controller('admin')
export class AdminPublicationsController {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  private slugFor<T extends { slug?: string }>(d: T, base: string, model: 'publication' | 'publicationIssue' | 'podcastEpisode') {
    if (d.slug) return Promise.resolve(d.slug);
    const taken = async (s: string) => !!(await (this.prisma[model] as unknown as { findUnique(a: object): Promise<unknown> }).findUnique({ where: { slug: s } }));
    return uniqueSlug(base, taken, model === 'publication' ? 'publication' : 'item');
  }

  @Get('publications') async list() {
    const rows = await this.prisma.publication.findMany({
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      include: { _count: { select: { publicationIssues: true, podcastEpisodes: true } } },
    });
    return rows.map((p) => ({ ...p, externalLinks: parseLinks(p.externalLinks) }));
  }
  @Post('publications') async create(@CurrentUser() me: AuthUser, @Body() d: PublicationDto) {
    const p = await this.prisma.publication.create({
      data: { ...d, slug: await this.slugFor(d, d.nameEn || d.nameFa, 'publication'), externalLinks: cleanLinks(d.externalLinks) },
    });
    await this.audit.log({ actorId: me.id, action: 'publication.create', entityType: 'publications', entityId: p.id });
    return { ...p, externalLinks: parseLinks(p.externalLinks) };
  }
  @Patch('publications/:id') async update(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: PublicationDto) {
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
  @Delete('publications/:id') async remove(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    const cur = await this.prisma.publication.findUnique({ where: { id }, include: { _count: { select: { publicationIssues: true, podcastEpisodes: true } } } });
    if (!cur) throw notFound();
    if (cur._count.publicationIssues || cur._count.podcastEpisodes)
      throw badRequest('publication_in_use', cur.pubType === 'magazine' ? 'اول شماره‌های این نشریه را حذف کنید' : 'اول قسمت‌های این پادکست را حذف کنید');
    await this.prisma.publication.delete({ where: { id } });
    await this.audit.log({ actorId: me.id, action: 'publication.delete', entityType: 'publications', entityId: id });
    return { ok: true };
  }

  private async pubOfType(id: bigint, type: 'magazine' | 'podcast') {
    const p = await this.prisma.publication.findUnique({ where: { id } });
    if (!p) throw badRequest('unknown_publication', 'نشریه پیدا نشد');
    if (p.pubType !== type) throw badRequest('publication_type', type === 'magazine' ? 'این نشریه مجله نیست' : 'این نشریه پادکست نیست');
    return p;
  }

  private async numberFree(kind: 'issue' | 'episode', publicationId: bigint, n: number, except?: bigint) {
    const where = { publicationId, ...(except ? { NOT: { id: except } } : {}) };
    const taken =
      kind === 'issue'
        ? await this.prisma.publicationIssue.findFirst({ where: { ...where, issueNumber: n }, select: { id: true } })
        : await this.prisma.podcastEpisode.findFirst({ where: { ...where, episodeNumber: n }, select: { id: true } });
    if (taken) throw conflict('number_taken', kind === 'issue' ? `شمارهٔ ${n.toLocaleString('fa-IR')} قبلاً ثبت شده` : `قسمت ${n.toLocaleString('fa-IR')} قبلاً ثبت شده`);
  }

  @Get('publications/:id/issues') issues(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.prisma.publicationIssue.findMany({ where: { publicationId: id }, orderBy: { issueNumber: 'desc' } });
  }
  @Post('issues') async addIssue(@CurrentUser() me: AuthUser, @Body() d: IssueDto) {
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
  @Patch('issues/:id') async editIssue(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: IssueDto) {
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
  @Delete('issues/:id') async delIssue(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    await this.prisma.publicationIssue.delete({ where: { id } });
    await this.audit.log({ actorId: me.id, action: 'issue.delete', entityType: 'publication_issues', entityId: id });
    return { ok: true };
  }

  @Get('publications/:id/episodes') episodes(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.prisma.podcastEpisode.findMany({ where: { publicationId: id }, orderBy: { episodeNumber: 'desc' } });
  }
  @Post('episodes') async addEpisode(@CurrentUser() me: AuthUser, @Body() d: EpisodeDto) {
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
  @Patch('episodes/:id') async editEpisode(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: EpisodeDto) {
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
  @Delete('episodes/:id') async delEpisode(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    await this.prisma.podcastEpisode.delete({ where: { id } });
    await this.audit.log({ actorId: me.id, action: 'episode.delete', entityType: 'podcast_episodes', entityId: id });
    return { ok: true };
  }
}
