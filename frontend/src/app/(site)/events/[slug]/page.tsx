import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getEvent, getLeaderboard, listEvents } from '@/lib/content';
import type { EventDetail, EventSessionRow, EventSpeakerRow } from '@/lib/content-types';
import { LEVEL_LABEL, PHASE_LABEL, SESSION_LABEL, TYPE_LABEL, eventHref, ongoingDay, phaseOf, seriesLine, typeLine } from '@/lib/events';
import { dateShort, faDigits, time, weekday } from '@/lib/fa';
import { og, SITE_URL } from '@/lib/site';
import { EventCard } from '@/components/events/EventCard';
import { PostRow } from '@/components/news/PostRow';
import { CompetitionTabs } from '@/components/events/CompetitionTabs';
import { Leaderboard } from '@/components/events/Leaderboard';
import { RegisterBox } from '@/components/events/RegisterBox';
import { SpeakerCard } from '@/components/events/SpeakerCard';
import { SubmissionCall } from '@/components/events/SubmissionCall';
import { AltLang } from '@/components/site/AltLang';
import { Breadcrumb } from '@/components/site/PageIntro';
import { en, enHref } from '@/lib/en';
import { Cover } from '@/components/ui/Cover';
import { Icon } from '@/components/ui/Icon';
import { Pill } from '@/components/ui/Pill';
import styles from './detail.module.css';
import { mediaCount } from '@/lib/gallery';
import { renderTime } from '@/lib/render-time';

export const revalidate = 600;
/** Events are rendered on first visit and cached (ISR); new slugs need no rebuild. */
export function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const e = await getEvent(decodeURIComponent((await params).slug));
  if (!e) return { title: 'رویداد یافت نشد' };
  const url = eventHref(e.slug);
  return {
    title: e.titleFa,
    description: e.summaryFa ?? `${TYPE_LABEL[e.eventType]} انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز`,
    alternates: { canonical: url, ...(en(e.titleEn) && { languages: { fa: url, en: enHref(url), 'x-default': url } }) },
    openGraph: og({ type: 'website', url, title: e.titleFa, description: e.summaryFa ?? undefined, cover: e.coverUrl }),
  };
}

export default async function EventPage({ params }: Params) {
  const e = await getEvent(decodeURIComponent((await params).slug));
  if (!e) notFound();
  const now = renderTime();
  const phase = phaseOf(e, now);
  const isConf = e.eventType === 'conference';
  const isComp = e.eventType === 'competition';
  const [related, board] = await Promise.all([
    listEvents({ when: 'upcoming', pageSize: 4 })
      .then((r) => r.items.filter((x) => x.id !== e.id).slice(0, 3))
      .catch(() => []),
    isComp ? getLeaderboard(e.slug) : Promise.resolve(null),
  ]);
  const instructors = e.speakers.filter((s) => s.role === 'instructor' || s.role === 'mentor');
  const speakers = e.speakers.filter((s) => s.role === 'speaker' || s.role === 'host');
  const judges = e.speakers.filter((s) => s.role === 'judge');
  const outcomes = (e.outcomesFa ?? '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  // a series counts parts, not calendar days
  const day = e.plannedSessions ? seriesLine(e) : phase === 'ongoing' ? ongoingDay(e, now) : null;
  const who = (id: string) =>
    e.speakers
      .filter((p) => p.sessionId === id)
      .map((p) => p.fullNameFa)
      .join('، ');

  const about = (e.descriptionFa || outcomes.length > 0) && (
    <section className={styles.panel} aria-labelledby="about">
      <h2 id="about">دربارهٔ {TYPE_LABEL[e.eventType]}</h2>
      {e.descriptionFa && <div className="prose" dangerouslySetInnerHTML={{ __html: e.descriptionFa }} />}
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
  );

  return (
    <article className={styles.page}>
      <JsonLd e={e} />
      {!en(e.titleEn) && <AltLang href="/en/events" />}
      <div className="wrap">
        <div className={styles.coverWrap}>
          <Cover src={e.coverUrl} alt="" className={styles.cover} eager label="عکس رویداد" />
          {(phase !== 'upcoming' || day) && (
            <Pill tone={phase === 'ongoing' ? 'ok' : phase === 'cancelled' ? 'danger' : 'muted'} className={styles.coverPill}>
              {PHASE_LABEL[phase]}
              {day && `، ${day}`}
            </Pill>
          )}
        </div>

        <div className={styles.grid}>
          <div className={styles.main}>
            <header className={styles.head}>
              <Breadcrumb items={[{ href: '/events', label: 'رویدادها' }, { href: `/events?type=${e.eventType}`, label: `${TYPE_LABEL[e.eventType]}‌ها` }, { label: e.titleFa }]} />
              <div className={styles.tags}>
                <span className={styles.tagMain}>{typeLine(e, e.sessions.length)}</span>
                {isComp && e.minTeamSize && e.maxTeamSize && (
                  <span className={styles.tag}>
                    {faDigits(e.minTeamSize)} تا {faDigits(e.maxTeamSize)} نفر
                  </span>
                )}
                {isComp && board && board.rows.length > 0 && <span className={styles.tag}>{faDigits(board.rows.length)} تیم</span>}
                {e.level && <span className={styles.tag}>{LEVEL_LABEL[e.level]}</span>}
                {isConf && !e.plannedSessions && e.sessions.length > 0 && sameDayAll(e.sessions) && <span className={styles.tag}>یک‌روزه</span>}
                {!e.isOnline && !isComp && <span className={styles.tag}>حضوری</span>}
                {e.hasCertificate && <span className={styles.tag}>گواهی حضور</span>}
              </div>
              <h1 className={styles.title}>{e.titleFa}</h1>
              {e.summaryFa && <p className={styles.lead}>{e.summaryFa}</p>}
              {phase === 'cancelled' && (
                <p className={styles.cancelled} role="status">
                  <Icon name="alert" size={18} />
                  این رویداد لغو شده است. اگر هزینه‌ای پرداخت کرده‌اید، انجمن برای بازگرداندن آن با شما تماس می‌گیرد.
                </p>
              )}
            </header>

            {isComp ? (
              <CompetitionTabs
                tabs={[
                  ...(board && (board.rows.length > 0 || phase !== 'upcoming')
                    ? [{ id: 'live', label: phase === 'ongoing' ? 'نتایج زنده' : 'نتایج', body: <Leaderboard slug={e.slug} initial={board} live={phase === 'ongoing'} /> }]
                    : []),
                  {
                    id: 'about',
                    label: 'معرفی و قوانین',
                    body: (
                      <>
                        {about || <p className={styles.muted}>جزئیات قوانین به‌زودی اعلام می‌شود.</p>}
                        {e.sessions.length > 1 && <Sessions sessions={e.sessions} now={now} title="برنامهٔ مسابقه" />}
                        {judges.length > 0 && <People title="داوران" people={judges} />}
                      </>
                    ),
                  },
                  ...(board && board.rows.length > 0
                    ? [
                        {
                          id: 'teams',
                          label: `تیم‌ها (${faDigits(board.rows.length)})`,
                          body: (
                            <section className={styles.panel} aria-label="تیم‌های شرکت‌کننده">
                              <ul className={styles.teams}>
                                {[...board.rows]
                                  .sort((a, b) => a.name.localeCompare(b.name, 'fa'))
                                  .map((r) => (
                                    <li key={r.key}>
                                      <Icon name="users" size={16} />
                                      <bdi>{r.name}</bdi>
                                    </li>
                                  ))}
                              </ul>
                            </section>
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            ) : isConf ? (
              <>
                {speakers.length > 0 && <People title="سخنرانان" people={speakers} grid />}
                {e.plannedSessions ? <Sessions sessions={e.sessions} now={now} title="قسمت‌ها" planned={e.plannedSessions} who={who} /> : e.sessions.length > 0 && <Agenda e={e} />}
                {e.submissionsCloseAt && <SubmissionCall slug={e.slug} closesAt={e.submissionsCloseAt} />}
                {about}
              </>
            ) : (
              <>
                {about}
                {(e.sessions.length > 1 || e.plannedSessions) && <Sessions sessions={e.sessions} now={now} planned={e.plannedSessions} who={who} />}
                {instructors.length > 0 && <People title={e.eventType === 'visit' ? 'همراهان' : 'مدرسان'} people={instructors} />}
                {speakers.length > 0 && <People title="سخنرانان" people={speakers} />}
                {e.submissionsCloseAt && <SubmissionCall slug={e.slug} closesAt={e.submissionsCloseAt} />}
              </>
            )}

            {!e.isOnline && e.venueFa && (
              <section className={styles.panel} aria-labelledby="venue">
                <h2 id="venue">محل برگزاری</h2>
                <p className={styles.venue}>
                  <Icon name="pin" size={18} />
                  {e.venueFa}
                </p>
                <a
                  className={styles.mapLink}
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${e.venueFa} تبریز`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  مسیریابی روی نقشه
                </a>
              </section>
            )}

            {e.sponsors.length > 0 && (
              <section className={styles.sponsors} aria-labelledby="sponsors">
                <h2 id="sponsors">با حمایت</h2>
                <ul>
                  {e.sponsors.map((s) => (
                    <li key={s.id}>
                      {s.website ? (
                        <a href={s.website} target="_blank" rel="noopener noreferrer sponsored" title={s.nameFa}>
                          <SponsorMark s={s} />
                        </a>
                      ) : (
                        <SponsorMark s={s} />
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {(e.posts.length > 0 || e.albums.length > 0) && <Reports e={e} />}
          </div>

          <aside className={styles.aside} aria-label="ثبت‌نام">
            <RegisterBox event={stripForClient(e)} />
          </aside>
        </div>

        {related.length > 0 && (
          <section className={styles.related} aria-labelledby="related">
            <div className={styles.relatedHead}>
              <h2 id="related">رویدادهای مرتبط</h2>
              <Link href="/events" className={styles.more}>
                همهٔ رویدادها
                <Icon name="arrowNext" size={16} />
              </Link>
            </div>
            <div className={styles.relatedGrid}>
              {related.map((r) => (
                <EventCard key={r.id} e={r} now={now} />
              ))}
            </div>
          </section>
        )}
      </div>
    </article>
  );
}

/** What was published about the event afterwards: its news reports and photo albums. */
function Reports({ e }: { e: EventDetail }) {
  return (
    <section className={styles.panel} aria-labelledby="reports">
      <h2 id="reports">گزارش‌ها و عکس‌ها</h2>
      {e.posts.length > 0 && (
        <ul className={styles.reports}>
          {e.posts.map((p) => (
            <li key={p.id}>
              <PostRow p={p} />
            </li>
          ))}
        </ul>
      )}
      {e.albums.length > 0 && (
        <ul className={styles.albums}>
          {e.albums.map((a) => (
            <li key={a.id}>
              <Link href={`/gallery/${encodeURIComponent(a.slug)}`} className={styles.album}>
                <Cover src={a.coverUrl} label="" className={styles.albumCover} />
                <span className={styles.albumTitle}>{a.titleFa}</span>
                <span className={styles.albumMeta}>
                  <Icon name="image" size={14} />
                  {mediaCount(a)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Only what the registration box needs travels to the browser (the description HTML stays on the server). */
function stripForClient(e: EventDetail) {
  const { descriptionFa: _d, outcomesFa: _o, descriptionEn: _de, outcomesEn: _oe, speakers: _s, sponsors: _sp, posts: _p, albums: _a, ...rest } = e;
  return rest;
}

const sameDayAll = (s: EventSessionRow[]) => s.every((x) => dateShort(x.startsAt) === dateShort(s[0].startsAt));

/**
 * The sessions as a timeline. For a series, the parts that have no date yet follow as "به‌زودی" placeholders, up to
 * the planned number of parts.
 */
function Sessions({
  sessions,
  now,
  title = 'جلسه‌ها',
  planned = null,
  who,
}: {
  sessions: EventSessionRow[];
  now: number;
  title?: string;
  planned?: number | null;
  who?: (sessionId: string) => string;
}) {
  const week = 7 * 86_400_000;
  // the next session that hasn't ended is "this week" when it's within 7 days
  const next = sessions.find((s) => new Date(s.endsAt).getTime() > now);
  const parts = sessions.filter((s) => s.sessionType !== 'break').length;
  const tba = planned && planned > parts ? Array.from({ length: planned - parts }, (_, i) => sessions.length + i + 1) : [];
  return (
    <section className={styles.panel} aria-labelledby="sessions">
      <div className={styles.panelHead}>
        <h2 id="sessions">{title}</h2>
        <span className={styles.muted}>{planned ? `${faDigits(planned)} قسمت` : `${faDigits(sessions.length)} جلسه`}</span>
      </div>
      <ol className={styles.timeline}>
        {sessions.map((s, i) => {
          const done = new Date(s.endsAt).getTime() <= now;
          const soon = s === next && new Date(s.startsAt).getTime() - now < week;
          const names = who?.(s.id);
          return (
            <li key={s.id} className={done ? styles.done : soon ? styles.soon : undefined}>
              <span className={styles.num}>{faDigits(i + 1)}</span>
              <div className={styles.sessionBody}>
                <strong>{s.titleFa || `${planned ? 'قسمت' : 'جلسهٔ'} ${faDigits(i + 1)}`}</strong>
                <span>
                  {dateShort(s.startsAt)}، {weekday(s.startsAt)} {time(s.startsAt)} تا {time(s.endsAt)}
                  {s.venueFa && `، ${s.venueFa}`}
                </span>
                {names && <span>{names}</span>}
              </div>
              <span className={styles.state}>{done ? 'برگزار شد' : soon ? 'این هفته' : 'پیش‌رو'}</span>
            </li>
          );
        })}
        {tba.map((n) => (
          <li key={`tba-${n}`} className={styles.tba}>
            <span className={styles.num}>{faDigits(n)}</span>
            <div className={styles.sessionBody}>
              <strong>قسمت {faDigits(n)}</strong>
              <span>زمان و مهمان این قسمت متعاقباً اعلام می‌شود</span>
            </div>
            <span className={styles.state}>به‌زودی</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Agenda({ e }: { e: EventDetail }) {
  const byDay = new Map<string, EventSessionRow[]>();
  for (const s of e.sessions) {
    const k = dateShort(s.startsAt);
    byDay.set(k, [...(byDay.get(k) ?? []), s]);
  }
  const names = (id: string) =>
    e.speakers
      .filter((p) => p.sessionId === id)
      .map((p) => p.fullNameFa)
      .join('، ');
  return (
    <section className={styles.agenda} aria-labelledby="agenda">
      {[...byDay].map(([dayLabel, list], di) => (
        <div key={dayLabel}>
          <div className={styles.agendaHead}>
            <h2 id={di === 0 ? 'agenda' : undefined}>{di === 0 ? 'برنامهٔ همایش' : `روز ${faDigits(di + 1)}`}</h2>
            <span className={styles.muted}>
              {dateShort(list[0].startsAt)} {list[0].startsAt && weekday(list[0].startsAt)}
            </span>
          </div>
          <ol className={styles.agendaList}>
            {list.map((s) => {
              const who = names(s.id);
              const quiet = s.sessionType === 'break' || (s.sessionType === 'ceremony' && !who);
              return (
                <li key={s.id} className={quiet ? styles.quiet : undefined} data-type={s.sessionType}>
                  <time className={`${styles.at} mono`} dateTime={s.startsAt}>
                    {time(s.startsAt)}
                  </time>
                  <div className={styles.agendaBody}>
                    <strong>{s.titleFa || SESSION_LABEL[s.sessionType]}</strong>
                    {who && <span>{who}</span>}
                  </div>
                  {!quiet && s.sessionType !== 'session' && <span className={styles.kind}>{SESSION_LABEL[s.sessionType]}</span>}
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </section>
  );
}

function People({ title, people, grid }: { title: string; people: EventSpeakerRow[]; grid?: boolean }) {
  // a speaker may appear once per session; show each person once
  const seen = new Set<string>();
  const list = people.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
  return grid ? (
    <section aria-label={title} className={styles.peopleBlock}>
      <h2 className={styles.blockTitle}>{title}</h2>
      <ul className={styles.peopleGrid}>
        {list.map((p) => (
          <li key={p.id}>
            <SpeakerCard p={p} variant="card" />
          </li>
        ))}
      </ul>
    </section>
  ) : (
    <section className={styles.panel} aria-label={title}>
      <h2>{title}</h2>
      <ul className={styles.peopleRow}>
        {list.map((p) => (
          <li key={p.id}>
            <SpeakerCard p={p} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function SponsorMark({ s }: { s: EventDetail['sponsors'][number] }) {
  return s.logoUrl ? <img src={s.logoUrl} alt={s.nameFa} loading="lazy" /> : <span>{s.nameFa}</span>;
}

function JsonLd({ e }: { e: EventDetail }) {
  const url = `${SITE_URL}${eventHref(e.slug)}`;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: e.titleFa,
    description: e.summaryFa ?? undefined,
    startDate: e.startsAt,
    endDate: e.endsAt,
    url,
    image: e.coverUrl ? [new URL(e.coverUrl, SITE_URL).toString()] : undefined,
    eventStatus: e.status === 'cancelled' ? 'https://schema.org/EventCancelled' : 'https://schema.org/EventScheduled',
    eventAttendanceMode: e.isOnline ? 'https://schema.org/OnlineEventAttendanceMode' : 'https://schema.org/OfflineEventAttendanceMode',
    location: e.isOnline
      ? { '@type': 'VirtualLocation', url }
      : { '@type': 'Place', name: e.venueFa ?? 'دانشگاه تبریز', address: { '@type': 'PostalAddress', addressLocality: 'تبریز', addressCountry: 'IR' } },
    organizer: { '@type': 'Organization', name: 'انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز', url: SITE_URL },
    offers: {
      '@type': 'Offer',
      url,
      price: e.price,
      priceCurrency: 'IRR',
      availability: e.registration.state === 'open' || e.registration.state === 'walk_in' ? 'https://schema.org/InStock' : 'https://schema.org/SoldOut',
    },
  };
  // "<" is escaped so a title can never close the script tag
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
