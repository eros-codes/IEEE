import 'server-only';
import { cache } from 'react';
import type {
  Achievement,
  Banner,
  CourseCard,
  ElectionCard,
  Episode,
  EventCard,
  EventDetail,
  Issue,
  Leaderboard,
  Paged,
  PostCard,
  Publication,
  Settings,
  SponsorRow,
  TeamGroup,
  UsefulLink,
  Certificate,
  CourseDetail,
  CourseListItem,
  PostCategory,
  PostDetail,
  PostListItem,
  AlbumCard,
  AlbumDetail,
  SearchResult,
  ElectionDetail,
  EpisodeDetail,
  IssueDetail,
  PublicationDetail,
  PublicationFull,
  FaqItem,
  FaqPage,
  SpeakerPage,
} from './content-types';
import { apiDown, ContentError, findContent, getContent } from './server-api';

/**
 * Reads used by the public pages. Only "not found" becomes the empty value; any other failure goes to apiDown(),
 * so an API restart never gets cached as a page without events, courses or news.
 */
async function soft<T>(p: Promise<T>, empty: T): Promise<T> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof ContentError && e.status === 404) return empty;
    return apiDown(e, 'content');
  }
}
const emptyPage = <T>(): Paged<T> => ({ items: [], total: 0, page: 1, pageSize: 0, pages: 0 });

export interface EventQuery {
  type?: string;
  when?: 'upcoming' | 'ongoing' | 'past' | 'all';
  q?: string;
  page?: number;
  pageSize?: number;
  featured?: boolean;
  /** only events with an English title (the /en pages) */
  lang?: 'en';
}

export function listEvents(q: EventQuery = {}) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== '') sp.set(k, String(v));
  return getContent<Paged<EventCard>>(`/events?${sp}`, { tags: ['events'], revalidate: 600 });
}

/** One event; cached per request too (generateMetadata and the page read it once). */
export const getEvent = cache((slug: string) =>
  findContent<EventDetail>(`/events/${encodeURIComponent(slug)}`, { tags: ['events', 'speakers', 'sponsors', 'posts', 'gallery'], revalidate: 600 }),
);

export const getSettings = cache(() => soft(getContent<Settings>('/settings', { tags: ['site'] }), {} as Settings));
export const setting = (s: Settings, key: string, fallback = '') => s[key]?.fa?.trim() || fallback;
/** The English value of a setting (for /en); empty when the admin hasn't filled it in. */
export const settingEn = (s: Settings, key: string, fallback = '') => s[key]?.en?.trim() || fallback;

export const getUsefulLinks = cache(() => soft(getContent<UsefulLink[]>('/useful-links', { tags: ['site'] }), []));

/**
 * The home page's news: the newest featured post leads, however old it is ("featured" pins a post there until
 * another post is featured or the flag is removed), followed by the newest other posts; four in all.
 */
export function homeNews(latest: PostCard[], pinned: PostCard | undefined): PostCard[] {
  if (!pinned) return latest.slice(0, 4);
  return [pinned, ...latest.filter((p) => p.id !== pinned.id)].slice(0, 4);
}

/** Everything the home page shows, read in parallel. Each part falls back to empty on its own. */
export async function homeData() {
  const [settings, achievements, banner, upcoming, past, courses, elections, news, pinned, publications, team, sponsors] = await Promise.all([
    getSettings(),
    soft(getContent<Achievement[]>('/achievements?featured=true', { tags: ['achievements'] }), []),
    soft(getContent<Banner | null>('/banners/current', { tags: ['site'], revalidate: 300 }), null),
    soft(listEvents({ when: 'upcoming', pageSize: 6 }), emptyPage<EventCard>()),
    soft(listEvents({ when: 'past', pageSize: 4 }), emptyPage<EventCard>()),
    soft(getContent<Paged<CourseCard>>('/courses?pageSize=3', { tags: ['courses'] }), emptyPage<CourseCard>()),
    soft(getContent<ElectionCard[]>('/elections', { tags: ['elections'], revalidate: 300 }), []),
    soft(getContent<Paged<PostCard>>('/posts?type=news&pageSize=4', { tags: ['posts'] }), emptyPage<PostCard>()),
    soft(getContent<Paged<PostCard>>('/posts?type=news&featured=true&pageSize=1', { tags: ['posts'] }), emptyPage<PostCard>()),
    soft(getContent<Publication[]>('/publications', { tags: ['publications', 'podcasts'] }), []),
    getTeam(),
    soft(getContent<SponsorRow[]>('/sponsors', { tags: ['sponsors'] }), []),
  ]);
  const magazine = publications.find((p) => p.pubType === 'magazine');
  const podcast = publications.find((p) => p.pubType === 'podcast');
  const [issue, episode] = await Promise.all([magazine ? latestOf<Issue>(magazine.slug) : null, podcast ? latestOf<Episode>(podcast.slug) : null]);
  return {
    settings,
    achievements,
    banner,
    upcoming: upcoming.items,
    // the newest held first: shown on the home page only when nothing is coming up
    recentPast: past.items,
    courses: courses.items,
    elections,
    news: homeNews(news.items, pinned.items[0]),
    magazine: magazine && issue ? { pub: magazine, issue } : null,
    podcast: podcast && episode ? { pub: podcast, episode } : null,
    team: team.filter((g) => g.onHome).flatMap((g) => g.members),
    sponsors,
  };
}

/** The newest issue of a magazine or episode of a podcast. */
export async function latestOf<T extends Issue | Episode>(slug: string): Promise<T | null> {
  const p = await soft(findContent<Publication & { items: T[] }>(`/publications/${encodeURIComponent(slug)}`, { tags: ['publications', 'podcasts'] }), null);
  return p?.items[0] ?? null;
}

export function getCertificate(code: string) {
  // always fresh: a revoked certificate must show as revoked right away
  return findContent<Certificate>(`/certificates/${encodeURIComponent(code)}`, { tags: ['site'], revalidate: 0 });
}

export function getLeaderboard(slug: string) {
  return soft(getContent<Leaderboard>(`/events/${encodeURIComponent(slug)}/leaderboard`, { tags: ['events'], revalidate: 60 }), { rounds: [], rows: [] });
}

/* ------------------------------------------------------------------ courses */

export interface CourseQuery {
  level?: string;
  free?: boolean;
  q?: string;
  page?: number;
  pageSize?: number;
}

const qs = (o: object) => {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== '' && v !== false) sp.set(k, String(v));
  return sp.toString();
};

export function listCourses(q: CourseQuery = {}) {
  return getContent<Paged<CourseListItem>>(`/courses?${qs(q)}`, { tags: ['courses', 'speakers'], revalidate: 600 });
}

export const getCourse = cache((slug: string) => findContent<CourseDetail>(`/courses/${encodeURIComponent(slug)}`, { tags: ['courses', 'speakers'], revalidate: 600 }));

/* ------------------------------------------------------------------ posts */

export interface PostQuery {
  type?: 'news' | 'blog';
  category?: string;
  tag?: string;
  q?: string;
  page?: number;
  pageSize?: number;
  /** only posts with an English title (the /en pages) */
  lang?: 'en';
}

export function listPosts(q: PostQuery = {}) {
  return getContent<Paged<PostListItem>>(`/posts?${qs(q)}`, { tags: ['posts'], revalidate: 600 });
}

export const getPost = cache((slug: string) => findContent<PostDetail>(`/posts/${encodeURIComponent(slug)}`, { tags: ['posts'], revalidate: 600 }));

export function getPostCategories(type: 'news' | 'blog') {
  return soft(getContent<PostCategory[]>(`/post-categories?type=${type}`, { tags: ['posts'] }), []);
}

/* ------------------------------------------------------------------ about / team / achievements */

export const getTeam = cache(() => soft(getContent<TeamGroup[]>('/team', { tags: ['team'] }), []));
export const getAchievements = cache(() => soft(getContent<Achievement[]>('/achievements', { tags: ['achievements'] }), []));
export const getSponsors = cache(() => soft(getContent<SponsorRow[]>('/sponsors', { tags: ['sponsors'] }), []));

/** A speaker or instructor's page; null when there's no such (active) speaker. */
export const getSpeaker = cache((id: string) => findContent<SpeakerPage>(`/speakers/${encodeURIComponent(id)}`, { tags: ['speakers', 'courses', 'events'], revalidate: 600 }));

/** The questions at the bottom of a page; none (rather than an error page) when the API doesn't answer. */
export const getFaqs = cache((page: FaqPage) => soft(getContent<FaqItem[]>(`/faqs?page=${page}`, { tags: ['faqs'] }), []));

/** The numbers shown on the home page, about and partnership: a setting wins, otherwise what the site itself counts. */
export async function siteStats() {
  const [s, past, achievements] = await Promise.all([getSettings(), soft(listEvents({ when: 'past', pageSize: 1 }), emptyPage<EventCard>()), getAchievements()]);
  return {
    founded: Number(setting(s, 'site.founded_year')) || null,
    members: Number(setting(s, 'home.stat_members')) || null,
    events: Number(setting(s, 'home.stat_events')) || past.total,
    awards: Number(setting(s, 'home.stat_awards')) || achievements.length,
  };
}

/* ------------------------------------------------------------------ gallery */

export function listAlbums(page = 1, pageSize = 12, lang?: 'en') {
  return getContent<Paged<AlbumCard>>(`/gallery/albums?page=${page}&pageSize=${pageSize}${lang ? `&lang=${lang}` : ''}`, { tags: ['gallery', 'events'], revalidate: 600 });
}
export const getAlbum = cache((slug: string) => findContent<AlbumDetail>(`/gallery/albums/${encodeURIComponent(slug)}`, { tags: ['gallery', 'events'], revalidate: 600 }));

/* ------------------------------------------------------------------ publications */

export const listPublications = cache(() => soft(getContent<PublicationFull[]>('/publications', { tags: ['publications', 'podcasts'], revalidate: 600 }), []));
export const getPublication = cache((slug: string) =>
  findContent<PublicationDetail>(`/publications/${encodeURIComponent(slug)}`, { tags: ['publications', 'podcasts'], revalidate: 600 }),
);
export const getIssue = cache((slug: string) => findContent<IssueDetail>(`/issues/${encodeURIComponent(slug)}`, { tags: ['publications'], revalidate: 600 }));
export const getEpisode = cache((slug: string) => findContent<EpisodeDetail>(`/episodes/${encodeURIComponent(slug)}`, { tags: ['podcasts', 'publications'], revalidate: 600 }));

/* ------------------------------------------------------------------ elections */

export const listElections = cache(() => soft(getContent<ElectionCard[]>('/elections', { tags: ['elections'], revalidate: 300 }), []));
/** The public part only; who may vote and whether this person already did is read in the browser. */
export const getElection = cache((slug: string) => findContent<ElectionDetail>(`/elections/${encodeURIComponent(slug)}`, { tags: ['elections'], revalidate: 300 }));

/* ------------------------------------------------------------------ search */

export function search(q: string) {
  return getContent<SearchResult>(`/search?q=${encodeURIComponent(q)}`, { tags: ['posts', 'events', 'courses', 'publications', 'podcasts', 'gallery'], revalidate: 300 });
}
