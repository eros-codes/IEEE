import type { Metadata } from 'next';
import Link from 'next/link';
import { getPublication, listPublications } from '@/lib/content';
import type { EpisodeFull, IssueFull, PublicationDetail } from '@/lib/content-types';
import { faDigits } from '@/lib/fa';
import { downloadHref, itemHref, minutes, pubHref, season } from '@/lib/publications';
import { PodcastPlayer } from '@/components/home/PodcastPlayer';
import { EpisodeRow } from '@/components/publications/EpisodeRow';
import { IssueCover } from '@/components/publications/IssueCover';
import { PubLinks } from '@/components/publications/Links';
import { PageIntro } from '@/components/site/PageIntro';
import { ButtonLink } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import styles from './publications.module.css';

export const revalidate = 600;
export const metadata: Metadata = {
  title: 'نشریه و پادکست',
  description: 'نشریهٔ علمی و پادکست انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز؛ روایت دانشجویان از علم، صنعت و مسیر شغلی.',
  alternates: { canonical: '/publications' },
};

export default async function PublicationsPage() {
  const pubs = await listPublications();
  // no catch: a failed read must not be cached as "no issues yet" (getPublication already maps 404 to null)
  const details = (await Promise.all(pubs.map((p) => getPublication(p.slug)))).filter((x): x is PublicationDetail => !!x);
  const mags = details.filter((p) => p.pubType === 'magazine');
  const pods = details.filter((p) => p.pubType === 'podcast');

  return (
    <>
      <PageIntro
        title="نشریه و پادکست"
        crumbs={[{ label: 'نشریه و پادکست' }]}
        lead={
          mags[0] && pods[0]
            ? `«${mags[0].nameFa}» را بخوانید، «${pods[0].nameFa}» را بشنوید؛ روایت دانشجویان از علم، صنعت و مسیر شغلی.`
            : 'روایت دانشجویان از علم، صنعت و مسیر شغلی.'
        }
      >
        <ButtonLink href="/account/articles" variant="secondary" size="sm">
          <Icon name="file" size={16} />
          ارسال مقاله برای نشریه
        </ButtonLink>
      </PageIntro>
      <div className={`wrap ${styles.page}`}>
        {details.length === 0 && <p className={styles.empty}>نخستین شماره‌ها به‌زودی منتشر می‌شود.</p>}
        {mags.map((m) => (
          <Magazine key={m.id} m={m} />
        ))}
        {pods.map((p) => (
          <Podcast key={p.id} p={p} />
        ))}
      </div>
    </>
  );
}

function Magazine({ m }: { m: PublicationDetail }) {
  const issues = m.items as IssueFull[];
  const [latest, ...rest] = issues;
  return (
    <section className={styles.sec} id={m.slug} aria-labelledby={`${m.slug}-t`}>
      <div className={styles.head}>
        <h2 id={`${m.slug}-t`}>آرشیو نشریهٔ {m.nameFa}</h2>
        {issues.length > 1 && (
          <Link href={pubHref(m.slug)} className={styles.more}>
            همهٔ شماره‌ها <Icon name="arrowNext" size={16} />
          </Link>
        )}
      </div>
      {!latest ? (
        <p className={styles.empty}>نخستین شماره به‌زودی منتشر می‌شود.</p>
      ) : (
        <>
          <article className={styles.feature}>
            <Link href={itemHref(m.slug, latest.slug)} className={styles.featureCover} tabIndex={-1} aria-hidden="true">
              <IssueCover issue={latest} name={m.nameFa} size="lg" accent />
            </Link>
            <div className={styles.featureBody}>
              <span className={styles.kicker}>
                شمارهٔ {faDigits(latest.issueNumber)}
                {latest.publishedAt && `، ${season(latest.publishedAt)}`}
              </span>
              <h3>
                <Link href={itemHref(m.slug, latest.slug)}>{latest.titleFa}</Link>
              </h3>
              {latest.descriptionFa && <p>{latest.descriptionFa}</p>}
              {latest.pageCount && <span className={styles.facts}>{faDigits(latest.pageCount)} صفحه، PDF</span>}
              <div className={styles.actions}>
                <a href={downloadHref(latest.slug)} className={styles.primary}>
                  <Icon name="download" size={16} />
                  دانلود PDF
                </a>
                <Link href={itemHref(m.slug, latest.slug)} className={styles.secondary}>
                  جزئیات این شماره
                </Link>
              </div>
            </div>
          </article>
          {rest.length > 0 && (
            <ul className={styles.issues}>
              {rest.slice(0, 5).map((i) => (
                <li key={i.id}>
                  <Link href={itemHref(m.slug, i.slug)} className={styles.issue}>
                    <IssueCover issue={i} name={m.nameFa} size="sm" />
                    <strong>{i.titleFa}</strong>
                    {i.publishedAt && <span className={styles.issueDate}>{season(i.publishedAt)}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function Podcast({ p }: { p: PublicationDetail }) {
  const eps = p.items as EpisodeFull[];
  const [latest, ...rest] = eps;
  return (
    <section className={styles.sec} id="podcast" aria-labelledby={`${p.slug}-t`}>
      <div className={styles.head}>
        <h2 id={`${p.slug}-t`}>پادکست {p.nameFa}</h2>
        {eps.length > 5 && (
          <Link href={pubHref(p.slug)} className={styles.more}>
            همهٔ قسمت‌ها <Icon name="arrowNext" size={16} />
          </Link>
        )}
      </div>
      {!latest ? (
        <p className={styles.empty}>نخستین قسمت به‌زودی منتشر می‌شود.</p>
      ) : (
        <div className={styles.podGrid}>
          <article className={styles.podFeature}>
            <span className={styles.kicker}>
              قسمت {faDigits(latest.episodeNumber)}
              {latest.durationSeconds ? `، ${minutes(latest.durationSeconds)}` : ''}
            </span>
            <h3>
              <Link href={itemHref(p.slug, latest.slug)}>{latest.titleFa}</Link>
            </h3>
            {latest.guests && <p className={styles.guest}>مهمان: {latest.guests}</p>}
            {latest.descriptionFa && <p>{latest.descriptionFa}</p>}
            <PodcastPlayer src={latest.audioUrl} duration={latest.durationSeconds} title={latest.titleFa} slug={latest.slug} size="lg" />
            <PubLinks links={p.externalLinks} />
          </article>
          {rest.length > 0 && (
            <ul className={styles.eps}>
              {rest.slice(0, 4).map((e) => (
                <li key={e.id}>
                  <EpisodeRow e={e} pub={p.slug} special={e.isSpecial} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
