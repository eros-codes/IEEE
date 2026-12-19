import type { MetadataRoute } from 'next';
import { courseHref } from '@/lib/courses';
import { getSettings } from '@/lib/content';
import { electionHref } from '@/lib/elections';
import { speakerHref } from '@/lib/speakers';
import { featuresFrom } from '@/lib/features';
import { eventHref } from '@/lib/events';
import { postHref } from '@/lib/posts';
import { itemHref } from '@/lib/publications';
import { apiDown, getContent } from '@/lib/server-api';
import { SITE_URL } from '@/lib/site';

/** Rebuilt hourly, and when the admin publishes (the same cache tags as the pages). */
export const revalidate = 3600;

type When = string | null;
export interface Listing {
  /** en: it has an English page under /en */
  posts: { slug: string; updatedAt: When; en?: boolean }[];
  events: { slug: string; updatedAt: When; en?: boolean }[];
  courses: { slug: string; updatedAt: When }[];
  publications: { slug: string }[];
  issues: { slug: string; publication: string; updatedAt: When }[];
  episodes: { slug: string; publication: string; updatedAt: When }[];
  albums: { slug: string; en?: boolean }[];
  elections: { slug: string }[];
  speakers: { id: string; en?: boolean }[];
}

/** The sections with an English page at /en/<section> (each also listed in STATIC). */
const EN_STATIC = new Set(['/events', '/news', '/gallery', '/about', '/achievements', '/partnership', '/certificates', '/privacy', '/terms', '/cookies', '/refunds']);

const STATIC: [string, MetadataRoute.Sitemap[number]['changeFrequency'], number][] = [
  ['/events', 'daily', 0.9],
  ['/courses', 'weekly', 0.8],
  ['/news', 'daily', 0.8],
  ['/publications', 'weekly', 0.6],
  ['/elections', 'weekly', 0.5],
  ['/gallery', 'weekly', 0.5],
  ['/about', 'monthly', 0.6],
  ['/achievements', 'monthly', 0.5],
  ['/partnership', 'monthly', 0.5],
  ['/contact', 'yearly', 0.4],
  ['/certificates', 'yearly', 0.3],
  ['/privacy', 'yearly', 0.2],
  ['/terms', 'yearly', 0.2],
  ['/refunds', 'yearly', 0.2],
  ['/cookies', 'yearly', 0.2],
];

/** Every public page: the fixed sections, then each published event, course, post, issue, episode, album and election. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const url = (path: string) => `${SITE_URL}${path}`;
  const home = { fa: url('/'), en: url('/en') };
  const settings = await getSettings();
  const out: MetadataRoute.Sitemap = [
    { url: home.fa, changeFrequency: 'daily', priority: 1, alternates: { languages: home } },
    { url: home.en, changeFrequency: 'weekly', priority: 0.7, alternates: { languages: home } },
    ...STATIC.filter(([p]) => p !== '/elections' || featuresFrom(settings).elections).flatMap(([p, changeFrequency, priority]) => {
      if (!EN_STATIC.has(p)) return [{ url: url(p), changeFrequency, priority }];
      const languages = { fa: url(p), en: url(`/en${p}`) };
      return [
        { url: url(p), changeFrequency, priority, alternates: { languages } },
        { url: url(`/en${p}`), changeFrequency, priority: Math.round(priority * 7) / 10, alternates: { languages } },
      ];
    }),
  ];
  let d: Listing;
  try {
    d = await getContent<Listing>('/sitemap', { tags: ['posts', 'events', 'courses', 'publications', 'podcasts', 'gallery', 'elections', 'speakers'], revalidate });
  } catch (e) {
    // not a sitemap without events and news cached for 10 minutes: keep the last good one (or build it per request)
    return apiDown(e, '/sitemap');
  }
  const at = (w: When) => (w ? new Date(w) : undefined);
  /** a page and, when it has one, its English twin, each pointing at the other */
  const both = (path: string, hasEn: boolean | undefined, lastModified?: Date) => {
    if (!hasEn) return [{ url: url(path), lastModified }];
    const languages = { fa: url(path), en: url(`/en${path}`) };
    return [
      { url: url(path), lastModified, alternates: { languages } },
      { url: url(`/en${path}`), lastModified, alternates: { languages } },
    ];
  };
  out.push(
    ...d.events.flatMap((r) => both(eventHref(r.slug), r.en, at(r.updatedAt))),
    ...d.courses.map((r) => ({ url: url(courseHref(r.slug)), lastModified: at(r.updatedAt) })),
    ...d.posts.flatMap((r) => both(postHref(r.slug), r.en, at(r.updatedAt))),
    ...d.publications.map((r) => ({ url: url(`/publications/${encodeURIComponent(r.slug)}`) })),
    ...d.issues.map((r) => ({ url: url(itemHref(r.publication, r.slug)), lastModified: at(r.updatedAt) })),
    ...d.episodes.map((r) => ({ url: url(itemHref(r.publication, r.slug)), lastModified: at(r.updatedAt) })),
    ...d.albums.flatMap((r) => both(`/gallery/${encodeURIComponent(r.slug)}`, r.en)),
    ...d.elections.map((r) => ({ url: url(electionHref(r.slug)) })),
    ...(d.speakers ?? []).flatMap((r) => both(speakerHref(r.id), r.en)),
  );
  return out;
}
