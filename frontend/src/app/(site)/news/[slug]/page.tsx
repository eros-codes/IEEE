import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPost } from '@/lib/content';
import type { PostDetail } from '@/lib/content-types';
import { en, enHref } from '@/lib/en';
import { POST_TYPE_LABEL, authorName, postDate, postHref, readTime } from '@/lib/posts';
import { og, SITE_URL } from '@/lib/site';
import { PostRow } from '@/components/news/PostRow';
import { ShareButton } from '@/components/news/ShareButton';
import { ViewBeacon } from '@/components/news/ViewBeacon';
import { AltLang } from '@/components/site/AltLang';
import { Breadcrumb } from '@/components/site/PageIntro';
import { Cover } from '@/components/ui/Cover';
import styles from './article.module.css';

export const revalidate = 600;
export function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await getPost(decodeURIComponent((await params).slug));
  if (!p) return { title: 'مطلب پیدا نشد' };
  return {
    title: p.titleFa,
    description: p.summaryFa ?? undefined,
    // its English page exists only when it has an English title
    alternates: { canonical: postHref(p.slug), ...(en(p.titleEn) && { languages: { fa: postHref(p.slug), en: enHref(postHref(p.slug)), 'x-default': postHref(p.slug) } }) },
    openGraph: og({
      type: 'article',
      url: postHref(p.slug),
      title: p.titleFa,
      description: p.summaryFa ?? undefined,
      publishedTime: p.publishedAt ?? undefined,
      modifiedTime: p.updatedAt,
      // a news post is the branch's (its media team), whoever typed it in; a blog post is its member's
      authors: p.postType === 'blog' && p.author ? [authorName(p)] : undefined,
      tags: p.tags.map((t) => t.nameFa),
      cover: p.coverUrl,
    }),
  };
}

export default async function ArticlePage({ params }: Params) {
  const p = await getPost(decodeURIComponent((await params).slug));
  if (!p) notFound();
  const listHref = p.postType === 'blog' ? '/news?type=blog' : '/news';
  const typeLabel = POST_TYPE_LABEL[p.postType];
  const crumbs = [
    { href: listHref, label: typeLabel },
    ...(p.category ? [{ href: `${listHref}${p.postType === 'blog' ? '&' : '?'}category=${encodeURIComponent(p.category.slug)}`, label: p.category.nameFa }] : []),
    { label: p.titleFa },
  ];

  return (
    <div className={`wrap ${styles.layout} ${p.related.length ? '' : styles.solo}`}>
      <JsonLd p={p} />
      <ViewBeacon slug={p.slug} />
      {!en(p.titleEn) && <AltLang href="/en/news" />}
      <article className={styles.article}>
        <Breadcrumb items={crumbs} />
        <div className={styles.pills}>
          {p.category && <span className={styles.cat}>{p.category.nameFa}</span>}
          {p.publishedAt && (
            <time dateTime={p.publishedAt} className={styles.pill}>
              {postDate(p)}
            </time>
          )}
          {p.readingMinutes ? <span className={styles.pill}>{readTime(p)}</span> : null}
        </div>
        <h1 className={styles.h1}>{p.titleFa}</h1>
        <div className={styles.byline}>
          {p.postType === 'blog' && p.author ? (
            <span className={styles.author}>
              {p.author.avatarUrl ? (
                <img src={p.author.avatarUrl} alt="" className={styles.avatar} />
              ) : (
                <span className={`${styles.avatar} ${styles.initial}`} aria-hidden="true">
                  {p.author.firstNameFa.slice(0, 1)}
                </span>
              )}
              <span>
                <strong>{authorName(p)}</strong>
                <small>نویسندهٔ وبلاگ</small>
              </span>
            </span>
          ) : (
            <span className={styles.author}>
              <img src="/favicon.svg" alt="" className={`${styles.avatar} ${styles.mark}`} />
              <span>
                <strong>تیم رسانهٔ انجمن</strong>
                <small>IEEE دانشگاه تبریز</small>
              </span>
            </span>
          )}
          <ShareButton title={p.titleFa} />
        </div>
        {p.coverUrl && <Cover src={p.coverUrl} alt="" className={styles.cover} eager />}
        <div className={`prose ${styles.body}`} dangerouslySetInnerHTML={{ __html: p.bodyFa }} />
        {p.tags.length > 0 && (
          <ul className={styles.tags} aria-label="برچسب‌ها">
            {p.tags.map((t) => (
              <li key={t.slug}>
                <Link href={`${listHref}${p.postType === 'blog' ? '&' : '?'}tag=${encodeURIComponent(t.slug)}`}>#{t.nameFa.replace(/\s+/g, '_')}</Link>
              </li>
            ))}
          </ul>
        )}
        <Link href={listHref} className={styles.back}>
          همهٔ {p.postType === 'blog' ? 'پست‌های وبلاگ' : 'خبرها'}
        </Link>
      </article>

      {p.related.length > 0 && (
        <aside className={styles.side} aria-labelledby="related-t">
          <h2 id="related-t">{p.postType === 'blog' ? 'پست‌های مرتبط' : 'خبرهای مرتبط'}</h2>
          <ul>
            {p.related.map((r) => (
              <li key={r.id}>
                <PostRow p={r} />
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
}

function JsonLd({ p }: { p: PostDetail }) {
  const url = `${SITE_URL}${postHref(p.slug)}`;
  const data = {
    '@context': 'https://schema.org',
    '@type': p.postType === 'blog' ? 'BlogPosting' : 'NewsArticle',
    headline: p.titleFa,
    description: p.summaryFa ?? undefined,
    url,
    mainEntityOfPage: url,
    inLanguage: 'fa',
    datePublished: p.publishedAt ?? undefined,
    dateModified: p.updatedAt,
    image: p.coverUrl ? [new URL(p.coverUrl, SITE_URL).toString()] : undefined,
    author:
      p.postType === 'blog' && p.author ? { '@type': 'Person', name: authorName(p) } : { '@type': 'Organization', name: 'انجمن علمی دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز' },
    publisher: { '@type': 'Organization', name: 'انجمن علمی دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز', url: SITE_URL },
    keywords: p.tags.map((t) => t.nameFa).join('، ') || undefined,
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
