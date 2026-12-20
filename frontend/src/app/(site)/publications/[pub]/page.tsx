import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPublication } from '@/lib/content';
import type { EpisodeFull, IssueFull } from '@/lib/content-types';
import { faDigits } from '@/lib/fa';
import { itemHref, season } from '@/lib/publications';
import { EpisodeRow } from '@/components/publications/EpisodeRow';
import { IssueCover } from '@/components/publications/IssueCover';
import { PubLinks } from '@/components/publications/Links';
import { PageIntro } from '@/components/site/PageIntro';
import styles from '../publications.module.css';

export const revalidate = 600;
export function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ pub: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await getPublication(decodeURIComponent((await params).pub));
  if (!p) return { title: 'یافت نشد' };
  return {
    title: p.pubType === 'magazine' ? `آرشیو نشریهٔ ${p.nameFa}` : `پادکست ${p.nameFa}`,
    description: p.descriptionFa ?? undefined,
    alternates: { canonical: `/publications/${encodeURIComponent(p.slug)}` },
  };
}

export default async function PublicationPage({ params }: Params) {
  const p = await getPublication(decodeURIComponent((await params).pub));
  if (!p) notFound();
  const mag = p.pubType === 'magazine';
  return (
    <>
      <PageIntro
        title={mag ? `آرشیو نشریهٔ ${p.nameFa}` : `پادکست ${p.nameFa}`}
        crumbs={[{ href: '/publications', label: 'نشریه و پادکست' }, { label: p.nameFa }]}
        lead={p.descriptionFa ?? undefined}
      >
        <div style={{ marginTop: 16 }}>
          <PubLinks links={p.externalLinks} />
        </div>
      </PageIntro>
      <div className={`wrap ${styles.page}`}>
        <section className={styles.sec}>
          <h2 className="sr-only">{mag ? `${faDigits(p.items.length)} شماره` : `${faDigits(p.items.length)} قسمت`}</h2>
          {p.items.length === 0 ? (
            <p className={styles.empty}>{mag ? 'نخستین شماره به‌زودی منتشر می‌شود.' : 'نخستین قسمت به‌زودی منتشر می‌شود.'}</p>
          ) : mag ? (
            <ul className={styles.issues}>
              {(p.items as IssueFull[]).map((i, n) => (
                <li key={i.id}>
                  <Link href={itemHref(p.slug, i.slug)} className={styles.issue}>
                    <IssueCover issue={i} name={p.nameFa} size="sm" accent={n === 0} />
                    <strong>{i.titleFa}</strong>
                    <span className={styles.issueDate}>
                      شمارهٔ {faDigits(i.issueNumber)}
                      {i.publishedAt && `، ${season(i.publishedAt)}`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <ul className={styles.eps}>
              {(p.items as EpisodeFull[]).map((e) => (
                <li key={e.id}>
                  <EpisodeRow e={e} pub={p.slug} special={e.isSpecial} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
