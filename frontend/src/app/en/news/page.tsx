import type { Metadata } from 'next';
import Link from 'next/link';
import { listPosts } from '@/lib/content';
import type { PostListItem } from '@/lib/content-types';
import { en, enDate, enHref } from '@/lib/en';
import { postHref } from '@/lib/posts';
import { PostRow } from '@/components/news/PostRow';
import { PageIntro } from '@/components/site/PageIntro';
import { Pagination } from '@/components/site/Pagination';
import { Cover } from '@/components/ui/Cover';
import { Icon } from '@/components/ui/Icon';
import events from '@/app/(site)/events/events.module.css';
import styles from '@/app/(site)/news/news.module.css';

const PAGE_SIZE = 10;
type Search = { page?: string };
const pageOf = (sp: Search) => Math.max(1, Math.min(500, Number.parseInt(sp.page ?? '1', 10) || 1));

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const page = pageOf(await searchParams);
  return {
    title: 'News',
    description: 'News from the IEEE Student Branch at the University of Tabriz: events held, awards and announcements.',
    alternates: { canonical: '/en/news', languages: { fa: '/news', en: '/en/news', 'x-default': '/news' } },
    robots: page > 1 ? { index: false, follow: true } : undefined,
  };
}

/** The news that has English text (the rest is on the Persian page only). */
export default async function EnglishNews({ searchParams }: { searchParams: Promise<Search> }) {
  const page = pageOf(await searchParams);
  const data = await listPosts({ type: 'news', lang: 'en', page, pageSize: PAGE_SIZE });
  const items = data.items.filter((p) => en(p.titleEn));
  const lead = page === 1 && items.length ? (items.find((p) => p.isFeatured) ?? items[0]) : null;
  const rest = lead ? items.filter((p) => p !== lead) : items;
  const beside = lead ? rest.slice(0, 3) : [];
  const grid = lead ? rest.slice(3) : rest;

  return (
    <>
      <PageIntro en title="News" crumbs={[{ label: 'News' }]} lead="What the branch has been up to. More news, in Persian, is on the Persian page." />
      <div className="wrap">
        {items.length === 0 ? (
          <div className={events.empty}>
            <Icon name="file" size={28} />
            <h2>No news in English yet</h2>
            <p>
              Our news is written in Persian first. <Link href="/news">See the Persian news page</Link>.
            </p>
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
                        <PostRow p={p} as="h2" en />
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
                    <PostRow p={p} as="h2" en />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <Pagination en page={data.page} pages={data.pages} href={(p) => (p > 1 ? `/en/news?page=${p}` : '/en/news')} />
      </div>
    </>
  );
}

function Lead({ p }: { p: PostListItem }) {
  const line = [en(p.category?.nameEn), p.publishedAt && enDate(p.publishedAt)].filter(Boolean).join(' · ');
  const summary = en(p.summaryEn);
  return (
    <Link href={enHref(postHref(p.slug))} className={styles.lead}>
      <Cover src={p.coverUrl} label="News photo" className={styles.leadCover} eager />
      <span className={styles.leadBody}>
        {line && <span className={styles.line}>{line}</span>}
        <h2>{en(p.titleEn)}</h2>
        {summary && <p>{summary}</p>}
      </span>
    </Link>
  );
}
