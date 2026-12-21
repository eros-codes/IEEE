/**
 * Which Next.js cache tags an admin change makes stale, by the first path segment after /api/admin/.
 * The Next app tags its fetches with these names (fetch(url, { next: { tags: ['events'] } })), so the API
 * never needs to know the site's URLs. A tag covers the list pages and every detail page of that kind.
 * Segments not listed here (users, roles, payments, messages, …) don't change public pages.
 */
export const TAG_RULES: Record<string, readonly string[]> = {
  posts: ['posts'],
  'post-categories': ['posts'],
  tags: ['posts'],
  events: ['events'],
  speakers: ['speakers', 'events', 'courses'],
  courses: ['courses'],
  lessons: ['courses'],
  attachments: ['courses'],
  publications: ['publications'],
  issues: ['publications'],
  episodes: ['podcasts'],
  gallery: ['gallery'],
  achievements: ['achievements'],
  team: ['team'],
  'team-groups': ['team'],
  sponsors: ['sponsors', 'events'],
  faqs: ['faqs'],
  banners: ['site'],
  // elections.enabled shows or hides the election pages, the council heading's link and banners pointing there
  settings: ['site', 'elections', 'team'],
  'useful-links': ['site'],
  // admin/elections/site (the show/hide switch) lands here too
  elections: ['elections', 'team', 'site'],
  candidates: ['elections'],
  // an accepted article placed in (or taken out of) an issue is listed on that issue's page
  articles: ['publications'],
};

/** Sub-paths of a listed segment that only touch private data (no public page shows them). */
const PRIVATE_SUBPATHS = /^(events\/[^/]+\/(staff|certificates(\/one)?|attendance)|courses\/[^/]+\/(exam|review|submit))$/;

/**
 * Changes that reach pages of another kind: an album page links to its event, so editing, archiving or deleting the
 * event also makes the gallery stale.
 */
const ALSO: [RegExp, readonly string[]][] = [
  [/^events\/[^/]+(\/archive)?$/, ['gallery']],
  // showing or hiding elections changes the menus and footer of every page
  [/^elections\/site$/, ['site']],
];

/** Tags for a matched route pattern like "/api/admin/events/:id/speakers". */
export function tagsForRoute(routePath: string): string[] {
  const m = routePath.match(/^\/?(?:api\/)?admin\/(.+)$/);
  if (!m) return [];
  const rest = m[1].replace(/\/$/, '');
  if (PRIVATE_SUBPATHS.test(rest)) return [];
  const tags = new Set(TAG_RULES[rest.split('/')[0]] ?? []);
  for (const [re, extra] of ALSO) if (re.test(rest)) extra.forEach((t) => tags.add(t));
  return [...tags];
}

/** A response that sets a publish date in the future also needs a rebuild at that moment (scheduled posts, issues). */
export function scheduledAt(body: unknown, now = Date.now()): number | null {
  if (!body || typeof body !== 'object') return null;
  const v = (body as Record<string, unknown>).publishedAt;
  const t = v instanceof Date ? v.getTime() : typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isFinite(t) && t > now + 5_000 ? t : null;
}
