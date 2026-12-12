import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

/** Personal, payment and sign-in pages stay out of search engines; everything public is listed in the sitemap. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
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
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
