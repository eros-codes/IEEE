import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getSpeaker } from '@/lib/content';
import type { SpeakerPage as Speaker } from '@/lib/content-types';
import { EN_NAME, LEVEL_EN, ROLE_EN, TYPE_EN, en, enDate, enHref, enOg } from '@/lib/en';
import { courseHref } from '@/lib/courses';
import { eventHref } from '@/lib/events';
import { og, SITE_URL } from '@/lib/site';
import { renderTime } from '@/lib/render-time';
import { speakerHref } from '@/lib/speakers';
import { JsonLd } from '@/components/site/JsonLd';
import { PageIntro } from '@/components/site/PageIntro';
import { Cover } from '@/components/ui/Cover';
import { BrandIcon } from '@/components/ui/BrandIcon';
import styles from '@/app/(site)/speakers/[id]/speaker.module.css';

export const revalidate = 600;
export function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ id: string }> };
const load = async (params: Params['params']) => {
  const { id } = await params;
  return /^\d{1,18}$/.test(id) ? getSpeaker(id) : null;
};
const about = (s: Speaker) =>
  en(s.headlineEn) ??
  ([s.courses.length ? 'instructor of branch courses' : '', s.events.length ? 'speaker at branch events' : '']
    .filter(Boolean)
    .join(' and ')
    .replace(/^./, (c) => c.toUpperCase()) ||
    'Speaker and instructor');
const paras = (t: string) =>
  t
    .split(/\n\s*\n|\n/)
    .map((p) => p.trim())
    .filter(Boolean);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const s = await load(params);
  const name = s && en(s.fullNameEn);
  if (!s || !name) return { title: 'Not found' };
  const bio = en(s.bioEn);
  const description = `${name}, ${about(s)}${bio ? `: ${paras(bio)[0].slice(0, 200)}` : ''}`;
  const url = enHref(speakerHref(s.id));
  return {
    title: name,
    description,
    alternates: { canonical: url, languages: { fa: speakerHref(s.id), en: url, 'x-default': speakerHref(s.id) } },
    openGraph: og({ type: 'profile', url, title: name, description, cover: s.photoUrl, ...enOg }),
    ...(!bio && !s.events.some((e) => en(e.titleEn)) ? { robots: { index: false, follow: true } } : {}),
  };
}

/** A speaker or instructor in English. One with no English name has no English page. */
export default async function EnglishSpeaker({ params }: Params) {
  const s = await load(params);
  if (!s) notFound();
  const name = en(s.fullNameEn);
  if (!name) redirect(speakerHref(s.id));
  const bio = en(s.bioEn);
  const now = renderTime();
  const events = s.events.filter((e) => en(e.titleEn));
  const upcoming = events.filter((e) => new Date(e.startsAt).getTime() >= now).reverse();
  const past = events.filter((e) => new Date(e.startsAt).getTime() < now);
  const courses = s.courses.filter((c) => en(c.titleEn));

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'ProfilePage',
          url: `${SITE_URL}${enHref(speakerHref(s.id))}`,
          inLanguage: 'en',
          mainEntity: {
            '@type': 'Person',
            '@id': `${SITE_URL}${speakerHref(s.id)}#person`,
            name,
            ...(en(s.headlineEn) ? { jobTitle: en(s.headlineEn) } : {}),
            ...(bio ? { description: paras(bio).join(' ').slice(0, 500) } : {}),
            ...(s.photoUrl ? { image: new URL(s.photoUrl, SITE_URL).toString() } : {}),
            ...(s.linkedinUrl ? { sameAs: [s.linkedinUrl] } : {}),
            affiliation: { '@type': 'Organization', '@id': `${SITE_URL}/#organization`, name: EN_NAME },
          },
        }}
      />
      <PageIntro en title={name} crumbs={[{ label: name }]} lead={about(s)} />
      <div className={`wrap ${styles.page}`}>
        <aside className={styles.card} aria-label="Profile">
          {s.photoUrl ? (
            <img src={s.photoUrl} alt={name} className={styles.photo} />
          ) : (
            <span className={`${styles.photo} ${styles.initials}`} aria-hidden="true">
              {name.replace(/^(Dr\.?|Eng\.?|Prof\.?)\s+/i, '').slice(0, 1)}
            </span>
          )}
          {s.linkedinUrl && (
            <a href={s.linkedinUrl} target="_blank" rel="noopener noreferrer me" className={styles.social}>
              <BrandIcon name="linkedin" size={16} /> LinkedIn
            </a>
          )}
        </aside>

        <div className={styles.main}>
          {bio && (
            <section aria-labelledby="bio-t">
              <h2 id="bio-t">About {name}</h2>
              <div className="prose">
                {paras(bio).map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            </section>
          )}

          {courses.length > 0 && (
            <section aria-labelledby="courses-t">
              <h2 id="courses-t">Courses</h2>
              <ul className={styles.list}>
                {courses.map((c) => (
                  <li key={c.id}>
                    <Link href={courseHref(c.slug)} className={styles.item} hrefLang="fa">
                      <Cover src={c.coverUrl} className={styles.cover} label="" />
                      <span className={styles.text}>
                        <strong>{en(c.titleEn)}</strong>
                        <small>
                          {[
                            c.delivery === 'in_person' ? 'In person' : 'Video course',
                            c.level ? LEVEL_EN[c.level as keyof typeof LEVEL_EN] : '',
                            c.hasCertificate ? 'Certificate' : '',
                            'Persian page',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {[
            { id: 'upcoming', title: 'Upcoming events', list: upcoming },
            { id: 'past', title: 'Past events', list: past },
          ]
            .filter((g) => g.list.length)
            .map((g) => (
              <section key={g.id} aria-labelledby={`${g.id}-t`}>
                <h2 id={`${g.id}-t`}>{g.title}</h2>
                <ul className={styles.list}>
                  {g.list.map((e) => (
                    <li key={e.id}>
                      <Link href={enHref(eventHref(e.slug))} className={styles.item}>
                        <Cover src={e.coverUrl} className={styles.cover} label="" />
                        <span className={styles.text}>
                          <strong>{en(e.titleEn)}</strong>
                          <small>
                            {[TYPE_EN[e.eventType], enDate(e.startsAt), e.isOnline ? 'Online' : '', e.roles.map((r) => ROLE_EN[r]).join(', ')].filter(Boolean).join(' · ')}
                            {e.status === 'cancelled' && ' · Cancelled'}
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
