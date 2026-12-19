import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getSpeaker } from '@/lib/content';
import type { SpeakerPage as Speaker } from '@/lib/content-types';
import { courseHref } from '@/lib/courses';
import { eventHref, LEVEL_LABEL, ROLE_LABEL, TYPE_LABEL } from '@/lib/events';
import { formatJalali } from '@/lib/fa';
import { ORG_NAME } from '@/lib/org';
import { og, SITE_URL } from '@/lib/site';
import { renderTime } from '@/lib/render-time';
import { speakerHref } from '@/lib/speakers';
import { JsonLd } from '@/components/site/JsonLd';
import { AltLang } from '@/components/site/AltLang';
import { en, enHref } from '@/lib/en';
import { PageIntro } from '@/components/site/PageIntro';
import { Cover } from '@/components/ui/Cover';
import { BrandIcon } from '@/components/ui/BrandIcon';
import styles from './speaker.module.css';

export const revalidate = 600;
export function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ id: string }> };

const load = async (params: Params['params']) => {
  const { id } = await params;
  return /^\d{1,18}$/.test(id) ? getSpeaker(id) : null;
};
/** Who they are in one line: the headline, or what they did here. */
const about = (s: Speaker) =>
  s.headlineFa || [s.courses.length ? 'مدرس دوره‌های انجمن' : '', s.events.length ? 'سخنران رویدادهای انجمن' : ''].filter(Boolean).join(' و ') || 'سخنران و مدرس انجمن';
const paras = (t: string) =>
  t
    .split(/\n\s*\n|\n/)
    .map((p) => p.trim())
    .filter(Boolean);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const s = await load(params);
  if (!s) return { title: 'سخنران پیدا نشد' };
  const description = `${s.fullNameFa}، ${about(s)}${s.bioFa ? `: ${paras(s.bioFa)[0].slice(0, 200)}` : ''}`;
  return {
    title: s.fullNameFa,
    description,
    alternates: { canonical: speakerHref(s.id), ...(en(s.fullNameEn) && { languages: { fa: speakerHref(s.id), en: enHref(speakerHref(s.id)), 'x-default': speakerHref(s.id) } }) },
    openGraph: og({ type: 'profile', url: speakerHref(s.id), title: s.fullNameFa, description, cover: s.photoUrl }),
    // nothing to show yet (no bio, no course or event on the site): kept out of search results
    ...(!s.bioFa && !s.courses.length && !s.events.length ? { robots: { index: false, follow: true } } : {}),
  };
}

/** A speaker or instructor: who they are, the courses they teach and the events they spoke at. */
export default async function SpeakerPage({ params }: Params) {
  const s = await load(params);
  if (!s) notFound();
  const now = renderTime();
  const upcoming = s.events.filter((e) => new Date(e.startsAt).getTime() >= now).reverse();
  const past = s.events.filter((e) => new Date(e.startsAt).getTime() < now);

  return (
    <>
      <JsonLd data={personLd(s)} />
      {!en(s.fullNameEn) && <AltLang href="/en" />}
      <PageIntro title={s.fullNameFa} crumbs={[{ label: s.fullNameFa }]} lead={about(s)}>
        {s.fullNameEn && (
          <p className={styles.en} dir="ltr" lang="en">
            {s.fullNameEn}
          </p>
        )}
      </PageIntro>
      <div className={`wrap ${styles.page}`}>
        <aside className={styles.card} aria-label="مشخصات">
          {s.photoUrl ? (
            <img src={s.photoUrl} alt={s.fullNameFa} className={styles.photo} />
          ) : (
            <span className={`${styles.photo} ${styles.initials}`} aria-hidden="true">
              {s.fullNameFa.replace(/^(دکتر|مهندس|استاد)\s+/, '').slice(0, 1)}
            </span>
          )}
          {s.linkedinUrl && (
            <a href={s.linkedinUrl} target="_blank" rel="noopener noreferrer me" className={styles.social}>
              <BrandIcon name="linkedin" size={16} /> لینکدین
            </a>
          )}
        </aside>

        <div className={styles.main}>
          {s.bioFa && (
            <section aria-labelledby="bio-t">
              <h2 id="bio-t">دربارهٔ {s.fullNameFa}</h2>
              <div className="prose">
                {paras(s.bioFa).map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            </section>
          )}

          {s.courses.length > 0 && (
            <section aria-labelledby="courses-t">
              <h2 id="courses-t">دوره‌ها</h2>
              <ul className={styles.list}>
                {s.courses.map((c) => (
                  <li key={c.id}>
                    <Link href={courseHref(c.slug)} className={styles.item}>
                      <Cover src={c.coverUrl} className={styles.cover} label="" />
                      <span className={styles.text}>
                        <strong>{c.titleFa}</strong>
                        <small>
                          {[c.delivery === 'in_person' ? 'حضوری' : 'ویدیویی', c.level ? LEVEL_LABEL[c.level as keyof typeof LEVEL_LABEL] : '', c.hasCertificate ? 'با گواهی' : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </small>
                        {c.summaryFa && <span className={styles.summary}>{c.summaryFa}</span>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {[
            { id: 'upcoming', title: 'رویدادهای پیش رو', list: upcoming },
            { id: 'past', title: 'رویدادهای گذشته', list: past },
          ]
            .filter((g) => g.list.length)
            .map((g) => (
              <section key={g.id} aria-labelledby={`${g.id}-t`}>
                <h2 id={`${g.id}-t`}>{g.title}</h2>
                <ul className={styles.list}>
                  {g.list.map((e) => (
                    <li key={e.id}>
                      <Link href={eventHref(e.slug)} className={styles.item}>
                        <Cover src={e.coverUrl} className={styles.cover} label="" />
                        <span className={styles.text}>
                          <strong>{e.titleFa}</strong>
                          <small>
                            {[TYPE_LABEL[e.eventType], formatJalali(e.startsAt), e.isOnline ? 'آنلاین' : e.venueFa, e.roles.map((r) => ROLE_LABEL[r]).join('، ')]
                              .filter(Boolean)
                              .join(' · ')}
                            {e.status === 'cancelled' && ' · لغوشده'}
                          </small>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
        </div>
      </div>
    </>
  );
}

/** schema.org Person: who they are, where they teach and speak (for search engines and AI assistants). */
function personLd(s: Speaker) {
  const url = `${SITE_URL}${speakerHref(s.id)}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    url,
    mainEntity: {
      '@type': 'Person',
      '@id': `${url}#person`,
      name: s.fullNameFa,
      ...(s.fullNameEn ? { alternateName: s.fullNameEn } : {}),
      ...(s.headlineFa ? { jobTitle: s.headlineFa } : {}),
      ...(s.bioFa ? { description: paras(s.bioFa).join(' ').slice(0, 500) } : {}),
      ...(s.photoUrl ? { image: new URL(s.photoUrl, SITE_URL).toString() } : {}),
      ...(s.linkedinUrl ? { sameAs: [s.linkedinUrl] } : {}),
      url,
      affiliation: { '@type': 'Organization', '@id': `${SITE_URL}/#organization`, name: ORG_NAME },
    },
  };
}
