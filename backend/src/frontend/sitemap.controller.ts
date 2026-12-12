import { Controller, Get, Header } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/auth.decorators';
import { visiblePost } from '../content/posts.service';
import { PrismaService } from '../prisma/prisma.service';

const MAX = 5000; // per kind; far more than this branch will ever publish
const live = () => ({ status: 'published', OR: [{ publishedAt: null }, { publishedAt: { lte: new Date() } }] });

/**
 * Everything public, for the site's sitemap.xml (Next builds the URLs; this only lists slugs and dates).
 * Same visibility rules as the public endpoints: drafts, reviews and future posts never appear.
 */
@ApiTags('site')
@Public()
@Controller('sitemap')
export class SitemapController {
  constructor(private prisma: PrismaService) {}

  @Get()
  @Header('Cache-Control', 'public, max-age=300')
  async sitemap() {
    const p = this.prisma;
    const [posts, events, courses, publications, issues, episodes, albums, elections, categories, tags] = await Promise.all([
      p.post.findMany({ where: visiblePost(), select: { slug: true, postType: true, updatedAt: true }, orderBy: { publishedAt: 'desc' }, take: MAX }),
      p.event.findMany({
        where: { status: { in: ['published', 'cancelled'] }, archivedAt: null },
        select: { slug: true, eventType: true, updatedAt: true },
        orderBy: { startsAt: 'desc' },
        take: MAX,
      }),
      p.course.findMany({ where: { status: 'published' }, select: { slug: true, updatedAt: true }, orderBy: { publishedAt: 'desc' }, take: MAX }),
      p.publication.findMany({ select: { slug: true }, take: MAX }),
      p.publicationIssue.findMany({
        where: live(),
        select: { slug: true, publishedAt: true, publication: { select: { slug: true } } },
        orderBy: { issueNumber: 'desc' },
        take: MAX,
      }),
      p.podcastEpisode.findMany({
        where: live(),
        select: { slug: true, publishedAt: true, publication: { select: { slug: true } } },
        orderBy: { episodeNumber: 'desc' },
        take: MAX,
      }),
      p.galleryAlbum.findMany({ where: { status: 'published', galleryPhotos: { some: { status: 'ready' } } }, select: { slug: true }, take: MAX }),
      p.election.findMany({ where: { status: { not: 'draft' } }, select: { slug: true }, take: MAX }),
      p.postCategory.findMany({ select: { slug: true, postType: true }, take: MAX }),
      p.tag.findMany({ select: { slug: true }, take: MAX }),
    ]);
    const flat = (rows: { slug: string; publishedAt: Date | null; publication: { slug: string } }[]) =>
      rows.map((r) => ({ slug: r.slug, publication: r.publication.slug, updatedAt: r.publishedAt }));
    return {
      generatedAt: new Date(),
      posts: posts.map((r) => ({ slug: r.slug, type: r.postType, updatedAt: r.updatedAt })),
      events: events.map((r) => ({ slug: r.slug, type: r.eventType, updatedAt: r.updatedAt })),
      courses,
      publications,
      issues: flat(issues),
      episodes: flat(episodes),
      albums,
      elections,
      categories: categories.map((r) => ({ slug: r.slug, type: r.postType })),
      tags,
    };
  }
}
