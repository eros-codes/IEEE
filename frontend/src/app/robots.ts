import type { MetadataRoute } from 'next';
import { SITE_URL, STAGING } from '@/lib/site';

/** Personal, payment and sign-in pages: out of every crawler's reach. */
const PRIVATE = [
  '/account',
  '/teach',
  '/admin',
  '/invite/',
  '/login',
  '/signup',
  '/payments',
  '/search',
  '/certificates/',
  '/api/',
  '/courses/*/checkout',
  '/courses/*/learn',
  '/courses/*/exam',
];

/**
 * AI assistants and answer engines, named on purpose: their crawlers for search answers, for fetching a page a user
 * asked about, and for training. The branch wants to be found and quoted, so all are allowed the public pages.
 * (A named group replaces the * group for that crawler, so each repeats the private paths.)
 */
const AI_CRAWLERS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'Applebot-Extended',
  'CCBot',
];

/** Everything public is listed in the sitemap; /llms.txt describes the site for AI assistants. */
export default function robots(): MetadataRoute.Robots {
  // the trial server: no crawler indexes a half-ready site with test payments under the real domain
  if (STAGING) return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: PRIVATE },
      { userAgent: AI_CRAWLERS, allow: '/', disallow: PRIVATE },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
