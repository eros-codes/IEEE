import { getSettings, listPosts } from '@/lib/content';
import { orgDescription } from '@/lib/org';
import { postHref } from '@/lib/posts';
import { apiDown } from '@/lib/server-api';
import { SITE_URL } from '@/lib/site';

/** Rebuilt every 10 minutes and when a post is published (the same cache tag as the news pages). */
export const revalidate = 600;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const abs = (u: string) => new URL(u, SITE_URL).toString();
const type = (u: string) => (/\.png$/i.test(u) ? 'image/png' : /\.webp$/i.test(u) ? 'image/webp' : 'image/jpeg');

/** RSS 2.0 of the latest 30 news and blog posts: for feed readers, and a quick way for crawlers to find new pages. */
export async function GET() {
  // the API not answering (a restart, or the build without it): not a feed without posts; built per request instead
  const [{ items }, settings] = await Promise.all([listPosts({ pageSize: 30 }), getSettings()]).catch((e: unknown) => apiDown(e, '/news/feed.xml'));
  const self = `${SITE_URL}/news/feed.xml`;
  const entries = items
    .filter((p) => p.publishedAt)
    .map((p) => {
      const url = abs(postHref(p.slug));
      return [
        '    <item>',
        `      <title>${esc(p.titleFa)}</title>`,
        `      <link>${esc(url)}</link>`,
        `      <guid isPermaLink="true">${esc(url)}</guid>`,
        `      <pubDate>${new Date(p.publishedAt!).toUTCString()}</pubDate>`,
        p.summaryFa ? `      <description>${esc(p.summaryFa)}</description>` : '',
        p.category ? `      <category>${esc(p.category.nameFa)}</category>` : '',
        ...p.tags.map((t) => `      <category>${esc(t.nameFa)}</category>`),
        p.author ? `      <dc:creator>${esc(`${p.author.firstNameFa} ${p.author.lastNameFa}`.trim())}</dc:creator>` : '',
        p.coverUrl ? `      <enclosure url="${esc(abs(p.coverUrl))}" type="${type(p.coverUrl)}" length="0" />` : '',
        '    </item>',
      ]
        .filter(Boolean)
        .join('\n');
    });
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    '  <channel>',
    '    <title>اخبار IEEE دانشگاه تبریز</title>',
    `    <link>${SITE_URL}/news</link>`,
    `    <atom:link href="${esc(self)}" rel="self" type="application/rss+xml" />`,
    `    <description>${esc(orgDescription(settings))}</description>`,
    '    <language>fa</language>',
    items[0]?.publishedAt ? `    <lastBuildDate>${new Date(items[0].publishedAt).toUTCString()}</lastBuildDate>` : '',
    ...entries,
    '  </channel>',
    '</rss>',
    '',
  ]
    .filter((l) => l !== '')
    .join('\n');
  return new Response(xml + '\n', { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=600' } });
}
