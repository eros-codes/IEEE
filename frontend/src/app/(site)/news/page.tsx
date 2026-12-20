import type { Metadata } from 'next';
import Link from 'next/link';
import { getPostCategories, listPosts } from '@/lib/content';
import type { PostListItem } from '@/lib/content-types';
import { faDigits } from '@/lib/fa';
import { POST_TYPE_LABEL, authorName, postDate, postHref, readTime } from '@/lib/posts';
import { PostRow } from '@/components/news/PostRow';
import { PageIntro } from '@/components/site/PageIntro';
import { Pagination } from '@/components/site/Pagination';
import { Cover } from '@/components/ui/Cover';
import { Icon } from '@/components/ui/Icon';
import events from '../events/events.module.css';
import styles from './news.module.css';

const PAGE_SIZE = 10;
type Search = { type?: string; category?: string; tag?: string; q?: string; page?: string };

const SLUG = /^[\p{L}\p{N}_-]{1,100}$/u;
function parse(sp: Search) {
  const type: 'news' | 'blog' = sp.type === 'blog' ? 'blog' : 'news';
  const category = sp.category && SLUG.test(sp.category) ? sp.category : '';
  const tag = sp.tag && SLUG.test(sp.tag) ? sp.tag : '';
  const q = (sp.q ?? '').trim().slice(0, 100);
  const page = Math.max(1, Math.min(500, Number.parseInt(sp.page ?? '1', 10) || 1));
  return { type, category, tag, q, page };
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const { type, category, tag, q, page } = parse(await searchParams);
  return {
    title: type === 'blog' ? 'وبلاگ اعضا' : 'اخبار و وبلاگ',
    description: 'خبرهای انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز، اطلاعیه‌ها و تجربه‌هایی که اعضا از پروژه‌ها و مسیر حرفه‌ای خود نوشته‌اند.',
    alternates: type === 'blog' ? { canonical: '/news?type=blog' } : { canonical: '/news', languages: { fa: '/news', en: '/en/news', 'x-default': '/news' } },
    robots: category || tag || q || page > 1 ? { index: false, follow: true } : undefined,
  };
}

export default async function NewsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { type, category, tag, q, page } = parse(await searchParams);
  const filtered = !!(category || tag || q);
  const [data, categories, other] = await Promise.all([
    listPosts({ type, category: category || undefined, tag: tag || undefined, q: q || undefined, page, pageSize: PAGE_SIZE }),
    getPostCategories(type),
    listPosts({ type: type === 'news' ? 'blog' : 'news', pageSize: 3 }).catch(() => null),
  ]);

  const href = (over: Partial<{ type: 'news' | 'blog'; category: string; tag: string; q: string; page: number }>) => {
    const v = { type, category, tag, q, page: 1, ...over };
    const sp = new URLSearchParams();
    if (v.type === 'blog') sp.set('type', 'blog');
    if (v.category) sp.set('category', v.category);
    if (v.tag) sp.set('tag', v.tag);
    if (v.q) sp.set('q', v.q);
    if (v.page > 1) sp.set('page', String(v.page));
    const s = sp.toString();
    return s ? `/news?${s}` : '/news';
  };

  // the first page leads with a big card (a featured post if there is one) and three short ones beside it
  const items = data.items;
  const lead = page === 1 && !filtered && items.length > 0 ? (items.find((p) => p.isFeatured) ?? items[0]) : null;
  const rest = lead ? items.filter((p) => p !== lead) : items;
  const beside = lead ? rest.slice(0, 3) : [];
  const grid = lead ? rest.slice(3) : rest;
  const catName = categories.find((c) => c.slug === category)?.nameFa;
  const tagName = tag ? (items.flatMap((p) => p.tags).find((t) => t.slug === tag)?.nameFa ?? tag) : '';

  return (
    <>
      <PageIntro
        title="اخبار و وبلاگ"
        crumbs={[{ label: type === 'blog' ? 'وبلاگ' : 'اخبار' }]}
        lead="اخبار انجمن، اطلاعیه‌ها و تجربه‌هایی که اعضا از پروژه‌ها و مسیر حرفه‌ای خود نوشته‌اند."
      />
      <div className={`wrap ${styles.layout}`}>
        <div className={styles.main}>
          <div className={events.filters}>
            <nav aria-label="نوع مطلب" className={events.chips}>
              {(['news', 'blog'] as const).map((t) => (
                <Link key={t} href={href({ type: t, category: '', tag: '' })} className={events.chip} aria-current={type === t ? 'true' : undefined} scroll={false}>
                  {POST_TYPE_LABEL[t]}
                </Link>
              ))}
            </nav>
            <form action="/news" className={events.search} role="search">
              {type === 'blog' && <input type="hidden" name="type" value="blog" />}
              {category && <input type="hidden" name="category" value={category} />}
              <label htmlFor="nw-q" className="sr-only">
                جستجو در مطالب
              </label>
              <input id="nw-q" name="q" type="search" defaultValue={q} placeholder="جستجو…" maxLength={100} />
              <button type="submit" aria-label="جستجو">
                <Icon name="search" size={17} />
              </button>
            </form>
          </div>

          {filtered && (
            <p className={events.found} aria-live="polite">
              {[catName && `دسته‌بندی «${catName}»`, tagName && `برچسب «${tagName}»`, q && `جستجوی «${q}»`].filter(Boolean).join('، ')}: {faDigits(data.total)} مطلب،{' '}
              <Link href={href({ category: '', tag: '', q: '' })}>نمایش همه</Link>
            </p>
          )}

          {items.length === 0 ? (
            <div className={events.empty}>
              <Icon name="file" size={28} />
              <h2>{filtered ? 'مطلبی یافت نشد' : type === 'blog' ? 'هنوز مطلبی در وبلاگ منتشر نشده است' : 'هنوز خبری منتشر نشده است'}</h2>
              <p>{filtered ? 'فیلتر را بردارید یا عبارت دیگری را جستجو کنید.' : 'به‌زودی مطالبی در این بخش منتشر می‌شود.'}</p>
            </div>
          ) : (
            <>
              {lead && (
                <div className={styles.top}>
                  <Lead p={lead} />
                  {beside.length > 0 && (
                    <ul className={styles.beside}>
                      {beside.map((p) => (
                        <li key={p.id}>
                          <PostRow p={p} as="h2" />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              {grid.length > 0 && (
                <ul className={styles.grid}>
                  {grid.map((p) => (
                    <li key={p.id}>
                      <PostRow p={p} as="h2" />
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          <Pagination page={data.page} pages={data.pages} href={(p) => href({ page: p })} />
        </div>

        <aside className={styles.side}>
          {categories.length > 0 && (
            <section className={styles.box} aria-labelledby="nw-cats">
              <h2 id="nw-cats">دسته‌بندی‌ها</h2>
              <ul className={styles.cats}>
                {categories.map((c) => (
                  <li key={c.id}>
                    <Link href={href({ category: category === c.slug ? '' : c.slug, tag: '' })} aria-current={category === c.slug ? 'true' : undefined}>
                      <span>{c.nameFa}</span>
                      <span className={styles.count}>{faDigits(c.postCount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {other && other.items.length > 0 && (
            <section className={styles.box} aria-labelledby="nw-other">
              <h2 id="nw-other">{type === 'news' ? 'از وبلاگ اعضا' : 'آخرین اخبار'}</h2>
              <ul className={styles.mini}>
                {other.items.map((p) => (
                  <li key={p.id}>
                    <Link href={postHref(p.slug)}>{p.titleFa}</Link>
                    <span>{[type === 'news' ? authorName(p) : postDate(p), readTime(p)].filter(Boolean).join('، ')}</span>
                  </li>
                ))}
              </ul>
              <Link href={href({ type: type === 'news' ? 'blog' : 'news', category: '', tag: '', q: '' })} className={styles.boxMore}>
                {type === 'news' ? 'همهٔ مطالب وبلاگ' : 'همهٔ اخبار'}
              </Link>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}

function Lead({ p }: { p: PostListItem }) {
  const line = [p.category?.nameFa, postDate(p)].filter(Boolean).join('، ');
  return (
    <Link href={postHref(p.slug)} className={styles.lead}>
      <Cover src={p.coverUrl} label="عکس خبر" className={styles.leadCover} eager />
      <span className={styles.leadBody}>
        {line && <span className={styles.line}>{line}</span>}
        <h2>{p.titleFa}</h2>
        {p.summaryFa && <p>{p.summaryFa}</p>}
        {p.postType === 'blog' && p.author && (
          <span className={styles.by}>
            {authorName(p)}
            {p.readingMinutes ? `، ${readTime(p)}` : ''}
          </span>
        )}
      </span>
    </Link>
  );
}
