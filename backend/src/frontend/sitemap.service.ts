import { Injectable } from '@nestjs/common';
import { visiblePost } from '../content/posts.service';
import { live } from '../content/publications.service';
import { VISIBLE } from '../courses/courses.service';
import { PrismaService } from '../prisma/prisma.service';
export const MAX = 5000;
/** It has an English page: an English text that isn't empty and isn't Persian (the same rule as the /en pages). */
const hasEn = (t: string | null) => !!t?.trim() && !/[\u0600-\u06FF]/.test(t);

@Injectable()
export class SitemapService {
  constructor(private prisma: PrismaService) {}

  async sitemap() {
    const p = this.prisma;
    const [posts, events, courses, publications, issues, episodes, albums, elections, categories, tags, speakers] = await Promise.all([
      p.post.findMany({ where: visiblePost(), select: { slug: true, postType: true, titleEn: true, updatedAt: true }, orderBy: { publishedAt: 'desc' }, take: MAX }),
      p.event.findMany({
        where: { status: { in: ['published', 'cancelled'] }, archivedAt: null },
        select: { slug: true, eventType: true, titleEn: true, updatedAt: true },
        orderBy: { startsAt: 'desc' },
        take: MAX,
      }),
      p.course.findMany({ where: VISIBLE, select: { slug: true, updatedAt: true }, orderBy: { publishedAt: { sort: 'desc', nulls: 'last' } }, take: MAX }),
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
      p.galleryAlbum.findMany({ where: { status: 'published', galleryPhotos: { some: { status: 'ready' } } }, select: { slug: true, titleEn: true }, take: MAX }),
      // none while elections are switched off for the site
      p.siteSetting
        .findUnique({ where: { settingKey: 'elections.enabled' } })
        .then((s) =>
          ['false', '0', 'off', 'no'].includes((s?.valueFa ?? '').trim().toLowerCase())
            ? []
            : p.election.findMany({ where: { status: { not: 'draft' } }, select: { slug: true }, take: MAX }),
        ),
      p.postCategory.findMany({ select: { slug: true, postType: true }, take: MAX }),
      p.tag.findMany({ select: { slug: true }, take: MAX }),
      // a speaker's page, once they teach a course or spoke at an event that's on the site (see PublicSiteService.speaker)
      p.speaker.findMany({
        where: {
          isActive: true,
          OR: [
            { courseInstructors: { some: { course: { status: 'published' } } } },
            { eventSpeakers: { some: { event: { status: { in: ['published', 'cancelled'] }, archivedAt: null } } } },
          ],
        },
        select: { id: true, fullNameEn: true },
        orderBy: { id: 'asc' },
        take: MAX,
      }),
    ]);
    const flat = (rows: { slug: string; publishedAt: Date | null; publication: { slug: string } }[]) =>
      rows.map((r) => ({ slug: r.slug, publication: r.publication.slug, updatedAt: r.publishedAt }));
    return {
      generatedAt: new Date(),
      posts: posts.map((r) => ({ slug: r.slug, type: r.postType, updatedAt: r.updatedAt, en: hasEn(r.titleEn) })),
      events: events.map((r) => ({ slug: r.slug, type: r.eventType, updatedAt: r.updatedAt, en: hasEn(r.titleEn) })),
      courses,
      publications,
      issues: flat(issues),
      episodes: flat(episodes),
      albums: albums.map((r) => ({ slug: r.slug, en: hasEn(r.titleEn) })),
      elections,
      categories: categories.map((r) => ({ slug: r.slug, type: r.postType })),
      speakers: speakers.map((r) => ({ id: r.id, en: hasEn(r.fullNameEn) })),
      tags,
    };
  }
}
