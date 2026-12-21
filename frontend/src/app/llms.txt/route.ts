import { getSettings, listCourses, listEvents, listPosts, listPublications, setting } from '@/lib/content';
import { courseHref } from '@/lib/courses';
import { cardDate, eventHref, TYPE_LABEL } from '@/lib/events';
import { formatDateTime } from '@/lib/fa';
import { featuresFrom } from '@/lib/features';
import { advisorName, ORG_NAME, ORG_NAME_EN, orgDescription, orgProfiles, UNIVERSITY } from '@/lib/org';
import { postHref } from '@/lib/posts';
import { apiDown } from '@/lib/server-api';
import { SITE_URL } from '@/lib/site';

/** Rebuilt hourly (and with the pages it lists, by their cache tags). */
export const revalidate = 3600;

const one = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const link = (title: string, path: string, note?: string | null) => `- [${one(title).replace(/[[\]]/g, '')}](${SITE_URL}${path})${one(note) ? `: ${one(note)}` : ''}`;

/**
 * /llms.txt (llmstxt.org): what this site is and where things are, in plain Markdown, for AI assistants and answer
 * engines (ChatGPT, Claude, Perplexity, Gemini). The facts come from the site settings; the lists from the site.
 */
export async function GET() {
  const [s, courses, events, posts, publications] = await Promise.all([
    getSettings(),
    listCourses({ pageSize: 20 }),
    listEvents({ when: 'upcoming', pageSize: 20 }),
    listPosts({ pageSize: 15 }),
    listPublications(),
  ]).catch((e: unknown) => apiDown(e, '/llms.txt')); // the API not answering: no half-empty file cached (see the sitemap)
  const founded = setting(s, 'site.founded_year');
  const advisor = advisorName(s);
  const facts = [
    `- نام کامل: ${ORG_NAME} (${ORG_NAME_EN})`,
    `- وابسته به: IEEE (https://www.ieee.org) و ${UNIVERSITY.name} (${UNIVERSITY.url})`,
    founded ? `- سال تأسیس: ${founded} هجری شمسی` : '',
    advisor ? `- استاد مشاور: ${advisor}` : '',
    setting(s, 'site.address') ? `- نشانی: ${one(setting(s, 'site.address'))}` : '',
    setting(s, 'site.email') ? `- ایمیل: ${setting(s, 'site.email')}` : '',
    ...orgProfiles(s).map((u) => `- صفحهٔ رسمی: ${u}`),
    '- عضویت: برای همهٔ دانشجویان علاقه‌مند، از هر دانشگاهی؛ ثبت‌نام در سایت رایگان است.',
  ].filter(Boolean);
  const sections = [
    link('رویدادها', '/events', 'رویدادها، کارگاه‌ها و مسابقه‌های پیش رو و گذشته، با ثبت‌نام آنلاین'),
    link('دوره‌ها', '/courses', 'دوره‌های ویدیویی و حضوری، با گواهی پایان دوره برای دوره‌هایی که گواهی دارند'),
    link('اخبار و بلاگ', '/news', 'خبرها و نوشته‌های انجمن؛ فید RSS: /news/feed.xml'),
    publications.some((p) => p.pubType === 'podcast' && (p.itemCount ?? 0) > 0)
      ? link('نشریه و پادکست', '/publications', 'شماره‌های نشریه و اپیزودهای پادکست انجمن')
      : link('نشریه', '/publications', 'شماره‌های نشریهٔ انجمن'),
    link('افتخارات', '/achievements', 'افتخارات ملی و بین‌المللی اعضا و انجمن'),
    link('گالری', '/gallery', 'عکس و ویدیوی رویدادها'),
    featuresFrom(s).elections ? link('انتخابات', '/elections', 'انتخابات شورای مرکزی و نتایج') : '',
    link('دربارهٔ ما', '/about', 'معرفی، شورای مرکزی، دبیران و راه‌های ارتباط'),
    link('همکاری و حمایت', '/partnership', 'حمایت مالی و همکاری با انجمن'),
    link('تماس', '/contact'),
    link('استعلام گواهی', '/certificates', 'بررسی اصالت گواهی‌های صادرشده با کد آن‌ها'),
  ].filter(Boolean);
  const out = ['# IEEE دانشگاه تبریز', '', `> ${one(orgDescription(s))}`, '', ...facts, '', '## بخش‌های سایت', '', ...sections];
  if (events.items.length)
    out.push(
      '',
      '## رویدادهای پیش رو',
      '',
      ...events.items.map((e) =>
        link(
          e.titleFa,
          eventHref(e.slug),
          `${TYPE_LABEL[e.eventType]}، ${formatDateTime(cardDate(e))}${e.isOnline ? '، آنلاین' : e.venueFa ? `، ${e.venueFa}` : ''}. ${one(e.summaryFa)}`,
        ),
      ),
    );
  if (courses.items.length) out.push('', '## دوره‌ها', '', ...courses.items.map((c) => link(c.titleFa, courseHref(c.slug), c.summaryFa)));
  if (posts.items.length) out.push('', '## تازه‌ترین نوشته‌ها', '', ...posts.items.map((p) => link(p.titleFa, postHref(p.slug), p.summaryFa)));
  out.push(
    '',
    '## Optional',
    '',
    link('قوانین و شرایط استفاده', '/terms'),
    link('حریم خصوصی', '/privacy'),
    link('بازگشت وجه', '/refunds'),
    link('کوکی‌ها', '/cookies'),
    link('English', '/en', 'a short introduction in English'),
    '',
  );
  return new Response(out.join('\n'), { headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
