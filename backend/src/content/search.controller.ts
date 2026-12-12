import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/auth.decorators';
import { badRequest } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';
import { visiblePost } from './posts.service';

/** Site-wide search box: up to 5 hits per kind. */
@ApiTags('search')
@Public()
@Controller('search')
export class SearchController {
  constructor(private prisma: PrismaService) {}

  @Get()
  async search(@Query('q') raw?: string) {
    const q = (raw ?? '').trim().replace(/ي/g, 'ی').replace(/ك/g, 'ک');
    if (q.length < 2) throw badRequest('query_short', 'حداقل ۲ حرف بنویسید');
    if (q.length > 100) throw badRequest('query_long', 'عبارت جستجو طولانی است');
    const has = (f: string) => ({ [f]: { contains: q, mode: 'insensitive' as const } });
    const now = new Date();
    const live = { status: 'published', OR: [{ publishedAt: null }, { publishedAt: { lte: now } }] };
    const [courses, events, posts, issues, episodes, albums] = await Promise.all([
      this.prisma.course.findMany({
        where: { status: 'published', OR: [has('titleFa'), has('titleEn'), has('summaryFa')] },
        select: { slug: true, titleFa: true, titleEn: true, coverUrl: true, level: true },
        orderBy: { publishedAt: 'desc' },
        take: 5,
      }),
      this.prisma.event.findMany({
        where: { status: 'published', archivedAt: null, OR: [has('titleFa'), has('titleEn'), has('summaryFa')] },
        select: { slug: true, eventType: true, titleFa: true, titleEn: true, coverUrl: true, startsAt: true },
        orderBy: { startsAt: 'desc' },
        take: 5,
      }),
      this.prisma.post.findMany({
        where: { AND: [visiblePost(), { OR: [has('titleFa'), has('titleEn'), has('summaryFa')] }] },
        select: { slug: true, postType: true, titleFa: true, titleEn: true, coverUrl: true, publishedAt: true },
        orderBy: { publishedAt: 'desc' },
        take: 5,
      }),
      this.prisma.publicationIssue.findMany({
        where: { AND: [live, { OR: [has('titleFa'), has('titleEn'), has('descriptionFa'), { publication: { OR: [has('nameFa'), has('nameEn')] } }] }] },
        select: { slug: true, issueNumber: true, titleFa: true, titleEn: true, coverUrl: true, publication: { select: { slug: true, nameFa: true } } },
        orderBy: { issueNumber: 'desc' },
        take: 5,
      }),
      this.prisma.podcastEpisode.findMany({
        where: { AND: [live, { OR: [has('titleFa'), has('titleEn'), has('guests'), { publication: { OR: [has('nameFa'), has('nameEn')] } }] }] },
        select: { slug: true, episodeNumber: true, titleFa: true, titleEn: true, coverUrl: true, publication: { select: { slug: true, nameFa: true } } },
        orderBy: { episodeNumber: 'desc' },
        take: 5,
      }),
      this.prisma.galleryAlbum.findMany({
        where: { status: 'published', galleryPhotos: { some: { status: 'ready' } }, OR: [has('titleFa'), has('titleEn')] },
        select: { slug: true, titleFa: true, titleEn: true, coverUrl: true, takenAt: true },
        take: 5,
      }),
    ]);
    return { q, courses, events, posts, issues, episodes, albums };
  }
}
