import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getEpisode, getIssue, getPublication } from '@/lib/content';
import type { EpisodeDetail, EpisodeFull, IssueDetail, IssueFull, PublicationDetail } from '@/lib/content-types';
import { dateLong, faDigits } from '@/lib/fa';
import { downloadHref, itemHref, minutes, pubHref, season } from '@/lib/publications';
import { SITE_URL } from '@/lib/site';
import { PodcastPlayer } from '@/components/home/PodcastPlayer';
import { EpisodeRow } from '@/components/publications/EpisodeRow';
import { IssueCover } from '@/components/publications/IssueCover';
import { PubLinks } from '@/components/publications/Links';
import { Breadcrumb } from '@/components/site/PageIntro';
import { Icon } from '@/components/ui/Icon';
import list from '../../publications.module.css';
import styles from './item.module.css';

export const revalidate = 600;
export function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ pub: string; item: string }> };

/** The publication and its issue or episode, or null when the item isn't in that publication. */
async function load(params: Params['params']) {
  const { pub, item } = await params;
  const p = await getPublication(decodeURIComponent(pub));
  if (!p) return null;
  const slug = decodeURIComponent(item);
  if (p.pubType === 'magazine') {
    const i = await getIssue(slug);
    return i && i.publication.slug === p.slug ? ({ kind: 'issue', p, i } as const) : null;
  }
  const e = await getEpisode(slug);
  return e && e.publication.slug === p.slug ? ({ kind: 'episode', p, e } as const) : null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const d = await load(params);
  if (!d) return { title: 'پیدا نشد' };
  const x = d.kind === 'issue' ? d.i : d.e;
  const href = itemHref(d.p.slug, x.slug);
  const title = d.kind === 'issue' ? `${d.p.nameFa} ${faDigits(d.i.issueNumber)}: ${x.titleFa}` : `${x.titleFa} — پادکست ${d.p.nameFa}`;
  return {
    title,
    description: x.descriptionFa ?? undefined,
    alternates: { canonical: href },
    openGraph: { type: 'article', url: href, title, images: x.coverUrl ? [{ url: x.coverUrl }] : undefined },
  };
}

export default async function ItemPage({ params }: Params) {
  const d = await load(params);
  if (!d) notFound();
  return d.kind === 'issue' ? <IssuePage p={d.p} i={d.i} /> : <EpisodePage p={d.p} e={d.e} />;
}

function IssuePage({ p, i }: { p: PublicationDetail; i: IssueDetail }) {
  const others = (p.items as IssueFull[]).filter((x) => x.id !== i.id).slice(0, 5);
  return (
    <div className={`wrap ${styles.page}`}>
      <JsonLd
        data={{
          '@type': 'PublicationIssue',
          issueNumber: i.issueNumber,
          name: i.titleFa,
          description: i.descriptionFa ?? undefined,
          datePublished: i.publishedAt ?? undefined,
          isPartOf: { '@type': 'Periodical', name: p.nameFa },
          url: `${SITE_URL}${itemHref(p.slug, i.slug)}`,
        }}
      />
      <Breadcrumb items={[{ href: '/publications', label: 'نشریه و پادکست' }, { href: pubHref(p.slug), label: p.nameFa }, { label: `شمارهٔ ${faDigits(i.issueNumber)}` }]} />
      <article className={styles.issue}>
        <div className={styles.issueBody}>
          <span className={list.kicker}>
            {p.nameFa}، شمارهٔ {faDigits(i.issueNumber)}
          </span>
          <h1>{i.titleFa}</h1>
          {i.descriptionFa && <p className={styles.lead}>{i.descriptionFa}</p>}
          <ul className={styles.pills}>
            {i.publishedAt && <li>{season(i.publishedAt)}</li>}
            {i.pageCount && <li>{faDigits(i.pageCount)} صفحه</li>}
            <li>PDF</li>
            {i.downloadCount > 0 && <li>{faDigits(i.downloadCount)} بار دانلود</li>}
          </ul>
          <div className={list.actions}>
            <a href={downloadHref(i.slug)} className={list.primary}>
              <Icon name="download" size={16} />
              دانلود PDF
            </a>
            <a href={downloadHref(i.slug)} className={list.secondary} target="_blank" rel="noopener">
              مطالعهٔ آنلاین
            </a>
          </div>
          {(i.prev || i.next) && (
            <nav className={styles.prevNext} aria-label="شماره‌های قبل و بعد">
              {i.prev ? (
                <Link href={itemHref(p.slug, i.prev.slug)} rel="prev">
                  <Icon name="arrowBack" size={16} />
                  شمارهٔ {faDigits(i.prev.issueNumber)}
                </Link>
              ) : (
                <span />
              )}
              {i.next && (
                <Link href={itemHref(p.slug, i.next.slug)} rel="next">
                  شمارهٔ {faDigits(i.next.issueNumber)}
                  <Icon name="arrowNext" size={16} />
                </Link>
              )}
            </nav>
          )}
        </div>
        <div className={styles.issueCover}>
          <IssueCover issue={i} name={p.nameFa} size="lg" accent />
        </div>
      </article>

      {!!i.articles?.length && (
        <section className={styles.desc} aria-labelledby="articles-t">
          <h2 id="articles-t">مقاله‌های این شماره</h2>
          <ol className={styles.articles}>
            {i.articles.map((x) => (
              <li key={x.id}>
                <strong>{x.titleFa}</strong>
                <small>{x.authors}</small>
              </li>
            ))}
          </ol>
          <p className={styles.small}>
            تو هم می‌تونی برای شماره‌های بعدی <Link href="/account/articles">مقاله بفرستی</Link>.
          </p>
        </section>
      )}

      {others.length > 0 && (
        <section className={list.sec} aria-labelledby="others-t">
          <div className={list.head}>
            <h2 id="others-t">شماره‌های دیگه</h2>
            <Link href={pubHref(p.slug)} className={list.more}>
              آرشیو <Icon name="arrowNext" size={16} />
            </Link>
          </div>
          <ul className={list.issues}>
            {others.map((x) => (
              <li key={x.id}>
                <Link href={itemHref(p.slug, x.slug)} className={list.issue}>
                  <IssueCover issue={x} name={p.nameFa} size="sm" />
                  <strong>{x.titleFa}</strong>
                  {x.publishedAt && <span>{season(x.publishedAt)}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function EpisodePage({ p, e }: { p: PublicationDetail; e: EpisodeDetail }) {
  const others = (p.items as EpisodeFull[]).filter((x) => x.id !== e.id).slice(0, 5);
  const meta = [e.guests && `مهمان: ${e.guests}`, minutes(e.durationSeconds), e.publishedAt && dateLong(e.publishedAt)].filter(Boolean).join('، ');
  return (
    <div className={`wrap ${styles.page}`}>
      <JsonLd
        data={{
          '@type': 'PodcastEpisode',
          episodeNumber: e.episodeNumber,
          name: e.titleFa,
          description: e.descriptionFa ?? undefined,
          datePublished: e.publishedAt ?? undefined,
          timeRequired: e.durationSeconds ? `PT${Math.round(e.durationSeconds / 60)}M` : undefined,
          associatedMedia: { '@type': 'MediaObject', contentUrl: e.audioUrl },
          partOfSeries: { '@type': 'PodcastSeries', name: p.nameFa },
          url: `${SITE_URL}${itemHref(p.slug, e.slug)}`,
        }}
      />
      <Breadcrumb
        items={[{ href: '/publications', label: 'نشریه و پادکست' }, { href: pubHref(p.slug), label: `پادکست ${p.nameFa}` }, { label: `قسمت ${faDigits(e.episodeNumber)}` }]}
      />
      <article className={styles.episode}>
        <div className={styles.epHead}>
          <span className={styles.epArt} aria-hidden="true">
            {e.coverUrl ? <img src={e.coverUrl} alt="" /> : <Icon name="mic" size={40} />}
          </span>
          <div>
            <span className={list.kicker}>
              قسمت {faDigits(e.episodeNumber)}
              {e.isSpecial && '، ویژه‌نامه'}
            </span>
            <h1>{e.titleFa}</h1>
            {meta && <p className={styles.epMeta}>{meta}</p>}
          </div>
        </div>
        <PodcastPlayer src={e.audioUrl} duration={e.durationSeconds} title={e.titleFa} slug={e.slug} rates size="lg" />
        <PubLinks
          links={e.publication.externalLinks}
          extra={
            <a href={e.audioUrl} download target="_blank" rel="noopener noreferrer">
              <Icon name="download" size={15} />
              دانلود MP3
            </a>
          }
        />
      </article>
      {e.descriptionFa && (
        <section className={styles.desc} aria-labelledby="desc-t">
          <h2 id="desc-t">توضیحات</h2>
          <p>{e.descriptionFa}</p>
        </section>
      )}
      {others.length > 0 && (
        <section className={list.sec} aria-labelledby="others-t">
          <div className={list.head}>
            <h2 id="others-t">قسمت‌های دیگه</h2>
            <Link href={pubHref(p.slug)} className={list.more}>
              همهٔ قسمت‌ها <Icon name="arrowNext" size={16} />
            </Link>
          </div>
          <ul className={list.eps}>
            {others.map((x) => (
              <li key={x.id}>
                <EpisodeRow e={x} pub={p.slug} special={x.isSpecial} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function JsonLd({ data }: { data: Record<string, unknown> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c') }} />;
}
