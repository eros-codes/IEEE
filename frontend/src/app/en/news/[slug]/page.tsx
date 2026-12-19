import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getPost } from '@/lib/content';
import type { PostDetail } from '@/lib/content-types';
import { en, enDate, enHref, enOg, EN_NAME } from '@/lib/en';
import { postHref } from '@/lib/posts';
import { og, SITE_URL } from '@/lib/site';
import { PostRow } from '@/components/news/PostRow';
import { ShareButton } from '@/components/news/ShareButton';
import { ViewBeacon } from '@/components/news/ViewBeacon';
import { Breadcrumb } from '@/components/site/PageIntro';
import { Cover } from '@/components/ui/Cover';
import styles from '@/app/(site)/news/[slug]/article.module.css';

export const revalidate = 600;
export function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ slug: string }> };
const load = async (params: Params['params']) => getPost(decodeURIComponent((await params).slug));

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await load(params);
  const title = p && en(p.titleEn);
  if (!p || !title) return { title: 'Not found' };
  const summary = en(p.summaryEn) ?? undefined;
  const url = enHref(postHref(p.slug));
  return {
    title,
    description: summary,
    alternates: { canonical: url, languages: { fa: postHref(p.slug), en: url, 'x-default': postHref(p.slug) } },
    openGraph: og({ type: 'article', url, title, description: summary, publishedTime: p.publishedAt ?? undefined, modifiedTime: p.updatedAt, cover: p.coverUrl, ...enOg }),
  };
}

/** A news post in English. One with no English title has no English page: the visitor gets the Persian one. */
export default async function EnglishArticle({ params }: Params) {
  const p = await load(params);
  if (!p) notFound();
  const title = en(p.titleEn);
  if (!title) redirect(postHref(p.slug));
  const summary = en(p.summaryEn);
  const body = p.bodyEn && !/[؀-ۿ]/.test(p.bodyEn.replace(/<[^>]*>/g, '')) ? p.bodyEn : null;
  const related = p.related.filter((r) => en(r.titleEn));
  const category = en(p.category?.nameEn);

  return (
    <div className={`wrap ${styles.layout} ${related.length ? '' : styles.solo}`}>
      <JsonLd p={p} title={title} summary={summary} />
      <ViewBeacon slug={p.slug} />
      <article className={styles.article}>
        <Breadcrumb en items={[{ href: '/en/news', label: 'News' }, { label: title }]} />
        <div className={styles.pills}>
          {category && <span className={styles.cat}>{category}</span>}
          {p.publishedAt && (
            <time dateTime={p.publishedAt} className={styles.pill}>
              {enDate(p.publishedAt)}
            </time>
          )}
        </div>
        <h1 className={styles.h1}>{title}</h1>
        <div className={styles.byline}>
          {/* a news post is the branch's; a member's blog post has no English name to show */}
          {p.postType === 'blog' ? (
            <span />
          ) : (
            <span className={styles.author}>
              <img src="/favicon.svg" alt="" className={`${styles.avatar} ${styles.mark}`} />
              <span>
                <strong>Media team</strong>
                <small>IEEE University of Tabriz</small>
              </span>
            </span>
          )}
          <ShareButton title={title} en />
        </div>
        {p.coverUrl && <Cover src={p.coverUrl} alt="" className={styles.cover} eager />}
        {body ? (
          <div className={`prose ${styles.body}`} dangerouslySetInnerHTML={{ __html: body }} />
        ) : (
          <div className={`prose ${styles.body}`}>
            {summary && <p>{summary}</p>}
            <p>
              <Link href={postHref(p.slug)} hrefLang="fa">
                The full article is in Persian
              </Link>
              .
            </p>
          </div>
        )}
        <Link href="/en/news" className={styles.back}>
          All news
        </Link>
      </article>

      {related.length > 0 && (
        <aside className={styles.side} aria-labelledby="related-t">
          <h2 id="related-t">Related news</h2>
          <ul>
            {related.map((r) => (
              <li key={r.id}>
                <PostRow p={r} en />
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
}

function JsonLd({ p, title, summary }: { p: PostDetail; title: string; summary: string | null }) {
  const url = `${SITE_URL}${enHref(postHref(p.slug))}`;
  const org = { '@type': 'Organization', name: EN_NAME, url: SITE_URL };
  const data = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: title,
    description: summary ?? undefined,
    url,
    mainEntityOfPage: url,
    inLanguage: 'en',
    datePublished: p.publishedAt ?? undefined,
    dateModified: p.updatedAt,
    image: p.coverUrl ? [new URL(p.coverUrl, SITE_URL).toString()] : undefined,
    author: org,
    publisher: org,
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
