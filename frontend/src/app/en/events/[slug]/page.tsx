import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getEvent, listEvents } from '@/lib/content';
import type { EventDetail, EventSessionRow } from '@/lib/content-types';
import {
  EN_NAME,
  LEVEL_EN,
  PHASE_EN,
  SESSION_EN,
  TYPE_EN,
  en,
  enDate,
  enHref,
  enOg,
  enRange,
  enTime,
  enWeekday,
  isFreeAmount,
  mediaCountEn,
  priceLabelEn,
  seriesLineEn,
  typeLineEn,
} from '@/lib/en';
import { eventHref, phaseOf } from '@/lib/events';
import { renderTime } from '@/lib/render-time';
import { og, SITE_URL } from '@/lib/site';
import { EventCard } from '@/components/events/EventCard';
import { SpeakerCard } from '@/components/events/SpeakerCard';
import { PostRow } from '@/components/news/PostRow';
import { Breadcrumb } from '@/components/site/PageIntro';
import { ButtonLink } from '@/components/ui/Button';
import { Cover } from '@/components/ui/Cover';
import { Icon } from '@/components/ui/Icon';
import { Pill } from '@/components/ui/Pill';
import styles from '@/app/(site)/events/[slug]/detail.module.css';
import own from './en-event.module.css';

export const revalidate = 600;
export function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ slug: string }> };
const load = async (params: Params['params']) => getEvent(decodeURIComponent((await params).slug));

/** Text of an HTML field with no Persian in it (an English field someone filled in Persian isn't shown). */
const enHtml = (html: string | null | undefined) => (html && html.trim() && !/[؀-ۿ]/.test(html.replace(/<[^>]*>/g, '')) ? html : null);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const e = await load(params);
  const title = e && en(e.titleEn);
  if (!e || !title) return { title: 'Not found' };
  const url = enHref(eventHref(e.slug));
  const description = en(e.summaryEn) ?? `${TYPE_EN[e.eventType]} by the ${EN_NAME}`;
  return {
    title,
    description,
    alternates: { canonical: url, languages: { fa: eventHref(e.slug), en: url, 'x-default': eventHref(e.slug) } },
    openGraph: og({ type: 'website', url, title, description, cover: e.coverUrl, ...enOg }),
  };
}

/**
 * An event in English: what, when, where, who, and the reports and photos afterwards. Registering happens on the
 * Persian page (the form, the payment and the texts are in Persian). An event with no English title has no English page.
 */
export default async function EnglishEvent({ params }: Params) {
  const e = await load(params);
  if (!e) notFound();
  const title = en(e.titleEn);
  if (!title) redirect(eventHref(e.slug));
  const now = renderTime();
  const phase = phaseOf(e, now);
  const summary = en(e.summaryEn);
  const description = enHtml(e.descriptionEn);
  const outcomes = (en(e.outcomesEn) ?? '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  const people = e.speakers.filter((s) => en(s.fullNameEn));
  const venue = en(e.venueEn);
  const posts = e.posts.filter((p) => en(p.titleEn));
  const albums = e.albums.filter((a) => en(a.titleEn));
  const sponsors = e.sponsors.filter((s) => en(s.nameEn));
  const series = seriesLineEn(e);
  const related = await listEvents({ when: 'upcoming', lang: 'en', pageSize: 4 })
    .then((r) => r.items.filter((x) => x.id !== e.id && en(x.titleEn)).slice(0, 3))
    .catch(() => []);
  const open = phase !== 'past' && phase !== 'cancelled' && (e.registration.state === 'open' || e.registration.state === 'waitlist');

  return (
    <article className={styles.page}>
      <JsonLd e={e} title={title} summary={summary} venue={venue} />
      <div className="wrap">
        <div className={styles.coverWrap}>
          <Cover src={e.coverUrl} alt="" className={styles.cover} eager label="Event photo" />
          {(phase !== 'upcoming' || series) && (
            <Pill tone={phase === 'ongoing' ? 'ok' : phase === 'cancelled' ? 'danger' : 'muted'} className={styles.coverPill}>
              {PHASE_EN[phase]}
              {series && ` · ${series}`}
            </Pill>
          )}
        </div>

        <div className={styles.grid}>
          <div className={styles.main}>
            <header className={styles.head}>
              <Breadcrumb en items={[{ href: '/en/events', label: 'Events' }, { label: title }]} />
              <div className={styles.tags}>
                <span className={styles.tagMain}>{typeLineEn(e)}</span>
                {e.level && <span className={styles.tag}>{LEVEL_EN[e.level]}</span>}
                {!e.isOnline && <span className={styles.tag}>In person</span>}
                {e.hasCertificate && <span className={styles.tag}>Certificate of attendance</span>}
              </div>
              <h1 className={styles.title}>{title}</h1>
              {summary && <p className={styles.lead}>{summary}</p>}
              {phase === 'cancelled' && (
                <p className={styles.cancelled} role="status">
                  <Icon name="alert" size={18} />
                  This event has been cancelled.
                </p>
              )}
            </header>

            {(description || outcomes.length > 0) && (
              <section className={styles.panel} aria-labelledby="about">
                <h2 id="about">About this {TYPE_EN[e.eventType].toLowerCase()}</h2>
                {description && <div className="prose" dangerouslySetInnerHTML={{ __html: description }} />}
                {outcomes.length > 0 && (
                  <ul className={styles.outcomes}>
                    {outcomes.map((o) => (
                      <li key={o}>
                        <Icon name="check" size={16} />
                        {o}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {(e.sessions.length > 1 || e.plannedSessions) && <Sessions sessions={e.sessions} now={now} planned={e.plannedSessions} />}

            {people.length > 0 && (
              <section className={styles.panel} aria-labelledby="people">
                <h2 id="people">Speakers and instructors</h2>
                <ul className={own.people}>
                  {people.map((p) => (
                    <li key={`${p.id}-${p.role}`}>
                      <SpeakerCard p={p} en />
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {!e.isOnline && venue && (
              <section className={styles.panel} aria-labelledby="venue">
                <h2 id="venue">Venue</h2>
                <p className={styles.venue}>
                  <Icon name="pin" size={18} />
                  {venue}
                </p>
                <a
                  className={styles.mapLink}
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${venue}, Tabriz`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Directions on the map
                </a>
              </section>
            )}

            {sponsors.length > 0 && (
              <section className={styles.panel} aria-labelledby="sponsors">
                <h2 id="sponsors">Supported by</h2>
                <ul className={own.sponsors}>
                  {sponsors.map((s) => (
                    <li key={s.id}>
                      {s.website ? (
                        <a href={s.website} target="_blank" rel="noopener noreferrer sponsored">
                          {en(s.nameEn)}
                        </a>
                      ) : (
                        en(s.nameEn)
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {(posts.length > 0 || albums.length > 0) && (
              <section className={styles.panel} aria-labelledby="reports">
                <h2 id="reports">Reports and photos</h2>
                {posts.length > 0 && (
                  <ul className={styles.reports}>
                    {posts.map((p) => (
                      <li key={p.id}>
                        <PostRow p={p} en />
                      </li>
                    ))}
                  </ul>
                )}
                {albums.length > 0 && (
                  <ul className={styles.albums}>
                    {albums.map((a) => (
                      <li key={a.id}>
                        <Link href={`/en/gallery/${encodeURIComponent(a.slug)}`} className={styles.album}>
                          <Cover src={a.coverUrl} label="" className={styles.albumCover} />
                          <span className={styles.albumTitle}>{en(a.titleEn)}</span>
                          <span className={styles.albumMeta}>
                            <Icon name="image" size={14} />
                            {mediaCountEn(a)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>

          <aside className={styles.aside} aria-label="Date and registration">
            <div className={`${styles.panel} ${own.box}`}>
              <p className={own.fact}>
                <Icon name="calendar" size={18} />
                <span>{e.seriesOpen && e.nextSessionAt ? `Next part: ${enDate(e.nextSessionAt)}` : enRange(e.startsAt, e.endsAt)}</span>
              </p>
              <p className={own.fact}>
                <Icon name={e.isOnline ? 'online' : 'pin'} size={18} />
                <span>{e.isOnline ? 'Online' : (venue ?? 'Venue to be announced')}</span>
              </p>
              <p className={own.fact}>
                <Icon name="ticket" size={18} />
                <span>{e.registration.state === 'walk_in' ? 'Free entry, no registration' : isFreeAmount(e.price) ? 'Free' : priceLabelEn(e)}</span>
              </p>
              {open && (
                <>
                  <ButtonLink href={eventHref(e.slug)} full hrefLang="fa">
                    {e.registration.state === 'waitlist' ? 'Join the waiting list' : 'Register'}
                  </ButtonLink>
                  <p className={own.note}>Registration and payment are in Persian.</p>
                </>
              )}
              <Link href={eventHref(e.slug)} hrefLang="fa" className={own.fa}>
                This page in Persian
              </Link>
            </div>
          </aside>
        </div>

        {related.length > 0 && (
          <section className={styles.related} aria-labelledby="related">
            <div className={styles.relatedHead}>
              <h2 id="related">Also coming up</h2>
              <Link href="/en/events" className={styles.more}>
                All events
                <Icon name="arrowBack" size={16} />
              </Link>
            </div>
            <div className={styles.relatedGrid}>
              {related.map((r) => (
                <EventCard key={r.id} e={r} now={now} en />
              ))}
            </div>
          </section>
        )}
      </div>
    </article>
  );
}

/** The parts of a series or the sessions of an event, with the parts still to be dated after them. */
function Sessions({ sessions, now, planned }: { sessions: EventSessionRow[]; now: number; planned: number | null }) {
  const real = sessions.filter((s) => s.sessionType !== 'break');
  const tba = planned && planned > real.length ? Array.from({ length: planned - real.length }, (_, i) => real.length + i + 1) : [];
  return (
    <section className={styles.panel} aria-labelledby="sessions">
      <div className={styles.panelHead}>
        <h2 id="sessions">{planned ? 'Parts' : 'Sessions'}</h2>
        <span className={styles.muted}>{planned ? `${planned} parts` : `${real.length} sessions`}</span>
      </div>
      <ol className={styles.timeline}>
        {real.map((s, i) => {
          const done = new Date(s.endsAt).getTime() <= now;
          const venue = en(s.venueEn);
          return (
            <li key={s.id} className={done ? styles.done : undefined}>
              <span className={styles.num}>{i + 1}</span>
              <div className={styles.sessionBody}>
                <strong>{en(s.titleEn) ?? `${planned ? 'Part' : SESSION_EN[s.sessionType]} ${i + 1}`}</strong>
                <span>
                  {enWeekday(s.startsAt)}, {enDate(s.startsAt)}, {enTime(s.startsAt)}–{enTime(s.endsAt)}
                  {venue && ` · ${venue}`}
                </span>
              </div>
              <span className={styles.state}>{done ? 'Held' : 'Upcoming'}</span>
            </li>
          );
        })}
        {tba.map((n) => (
          <li key={`tba-${n}`} className={styles.tba}>
            <span className={styles.num}>{n}</span>
            <div className={styles.sessionBody}>
              <strong>Part {n}</strong>
              <span>Date to be announced</span>
            </div>
            <span className={styles.state}>Soon</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function JsonLd({ e, title, summary, venue }: { e: EventDetail; title: string; summary: string | null; venue: string | null }) {
  const url = `${SITE_URL}${enHref(eventHref(e.slug))}`;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: title,
    description: summary ?? undefined,
    url,
    inLanguage: 'en',
    startDate: e.startsAt,
    endDate: e.endsAt,
    eventStatus: e.status === 'cancelled' ? 'https://schema.org/EventCancelled' : 'https://schema.org/EventScheduled',
    eventAttendanceMode: e.isOnline ? 'https://schema.org/OnlineEventAttendanceMode' : 'https://schema.org/OfflineEventAttendanceMode',
    location: e.isOnline
      ? { '@type': 'VirtualLocation', url }
      : { '@type': 'Place', name: venue ?? 'University of Tabriz', address: { '@type': 'PostalAddress', addressLocality: 'Tabriz', addressCountry: 'IR' } },
    image: e.coverUrl ? [new URL(e.coverUrl, SITE_URL).toString()] : undefined,
    organizer: { '@type': 'Organization', name: EN_NAME, url: SITE_URL },
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
