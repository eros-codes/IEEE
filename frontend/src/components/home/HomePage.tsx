import { featuresFrom } from '@/lib/features';
import Link from 'next/link';
import { homeData, setting } from '@/lib/content';
import type { CourseCard, ElectionCard, EventCard as Ev, PostCard, TeamMember } from '@/lib/content-types';
import { cardDate, eventHref, liveNow, phaseOf } from '@/lib/events';
import { downloadHref } from '@/lib/publications';
import { duration } from '@/lib/fa';
import { SITE_URL } from '@/lib/site';
import { renderTime } from '@/lib/render-time';
import { Banner } from './Banner';
import { BANNER_ART } from './bannerArt';
import { boardMarkup, boardScreens } from './board';
import { Countdown } from './Countdown';
import { MotionWhileVisible } from './MotionWhileVisible';
import { PodcastPlayer } from './PodcastPlayer';
import { HOME_LOCALES, type HomeData, type HomeLocale, type Lang } from './locale';
import { ButtonLink } from '@/components/ui/Button';
import { Cover } from '@/components/ui/Cover';
import { Icon } from '@/components/ui/Icon';
import styles from '@/app/(site)/home.module.css';
import own from '@/app/en/en.module.css';

/**
 * The home page, in Persian (/) or English (/en). Layout and rules live here once; words, formats and which field of
 * an item is shown come from the language's locale (./locale). The English page lists only items with English text,
 * and its links lead to the (Persian) pages of the site.
 */
export async function HomePage({ lang }: { lang: Lang }) {
  const L = HOME_LOCALES[lang];
  const d = await homeData();
  const now = renderTime();
  const s = d.settings;
  const founded = setting(s, 'site.founded_year');
  const members = Number(setting(s, 'home.stat_members')) || 0;

  const events = d.upcoming.filter(L.shows.event);
  const latestPast = d.latestPast && L.shows.event(d.latestPast) ? d.latestPast : null;
  const courses = d.courses.filter(L.shows.course);
  const news = d.news.filter(L.shows.news);
  const team = d.team.filter(L.shows.member);
  const magazine = d.magazine && L.shows.magazine(d.magazine) ? d.magazine : null;
  const podcast = d.podcast && L.shows.podcast(d.podcast) ? d.podcast : null;
  const en = lang === 'en';

  return (
    <div className={en ? own.en : undefined}>
      {!en && <OrgJsonLd email={setting(s, 'site.email')} links={[setting(s, 'site.instagram'), setting(s, 'site.telegram')].filter(Boolean)} />}
      <Hero L={L} d={d} now={now} founded={founded} members={members} />
      {d.banner && L.shows.banner(d.banner) && (
        <div className={`wrap ${styles.bannerWrap}`}>
          <Banner b={d.banner} en={en} visual={<span className={styles.art} dangerouslySetInnerHTML={{ __html: BANNER_ART }} />} />
        </div>
      )}
      <Events L={L} list={events} past={latestPast} now={now} />
      <Membership L={L} elections={featuresFrom(s).elections} />
      {courses.length > 0 && <Courses L={L} list={courses} />}
      {featuresFrom(s).elections && <Election L={L} list={d.elections} now={now} />}
      {news.length > 0 && <News L={L} list={news} />}
      {(magazine || podcast) && <Publications L={L} magazine={magazine} podcast={podcast} />}
      {team.length > 0 && <Team L={L} list={team} />}
      <Sponsors L={L} list={d.sponsors} />
      <Verify L={L} prefix={setting(s, 'certificate.code_prefix', 'TBZ_')} />
    </div>
  );
}

/* ------------------------------------------------------------------ hero */

function Hero({ L, d, now, founded, members }: { L: HomeLocale; d: HomeData; now: number; founded: string; members: number }) {
  const next = d.upcoming.find((e) => new Date(e.startsAt).getTime() > now) ?? d.upcoming[0];
  const awards = d.achievements.filter(L.shows.achievement).slice(0, 3);
  return (
    <section className={`navy ${styles.hero}`}>
      <div className="wrap">
        <div className={styles.heroGrid}>
          <div className={styles.heroText}>
            <h1 className={styles.rise} style={{ ['--d' as string]: '.08s' }}>
              {L.hero.h1(styles.brand)}
            </h1>
            <p className={`${styles.lead} ${styles.enter}`} style={{ ['--d' as string]: '.16s' }}>
              {L.hero.lead(founded)}
            </p>
            <div className={`${styles.cta} ${styles.enter}`} style={{ ['--d' as string]: '.24s' }}>
              <ButtonLink href="/account/membership" size="lg">
                {L.hero.join}
              </ButtonLink>
              <ButtonLink href="/about" variant="secondary" size="lg">
                {L.hero.about}
              </ButtonLink>
            </div>
          </div>
          <MotionWhileVisible className={`${styles.board} ${styles.enter}`} style={{ ['--d' as string]: '.1s' }}>
            <svg
              role="img"
              aria-label={L.hero.boardLabel}
              viewBox="0 0 560 480"
              direction="ltr"
              className={styles.circuit}
              dangerouslySetInnerHTML={{ __html: boardMarkup(boardScreens(next, now, founded, members)) }}
            />
          </MotionWhileVisible>
        </div>

        {awards.length > 0 && (
          <div className={styles.awards}>
            <div className={styles.awardsHead}>
              <h2>{L.hero.awards}</h2>
              <Link className={styles.more} href="/achievements">
                {L.hero.all}
                <Icon name={L.forward} size={16} />
              </Link>
            </div>
            <ul className={styles.awardGrid}>
              {awards.map((a) => {
                const { main, where, year } = L.hero.award(a);
                return (
                  <li key={a.id} className={styles.award}>
                    <span className={styles.awardIcon} aria-hidden="true">
                      <Icon name="award" size={20} />
                    </span>
                    <span className={styles.awardText}>
                      <strong>{main}</strong>
                      {where && (
                        <span dir="auto" className={styles.awardWhere}>
                          {where}
                        </span>
                      )}
                      {year && <span className={styles.awardYear}>{year}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ sections */

function Head({ L, title, lead, href, more }: { L: HomeLocale; title: string; lead?: string; href?: string; more?: string }) {
  return (
    <div className={styles.head}>
      <div>
        <h2>{title}</h2>
        {lead && <p>{lead}</p>}
      </div>
      {href && (
        <Link className={styles.more} href={href}>
          {more}
          <Icon name={L.forward} size={16} />
        </Link>
      )}
    </div>
  );
}

/**
 * What to go to next. The API orders by the next session (a series waiting for the date of its next part goes last).
 * The big card goes to something running right now, else a featured event, else the soonest; a cancelled event never
 * takes it. When there's room, the latest event held closes the list so its report and photos are one click away;
 * with nothing coming up it's the only one shown.
 */
function Events({ L, list, past, now }: { L: HomeLocale; list: Ev[]; past: Ev | null; now: number }) {
  const active = list.filter((e) => e.status !== 'cancelled');
  const feature = active.find((e) => liveNow(e, now)) ?? active.find((e) => e.isFeatured) ?? active[0] ?? list[0] ?? past;
  if (!feature) return null;
  const rest = list.filter((e) => e !== feature).slice(0, 3);
  const recent = past && past !== feature && rest.length < 3 ? past : null;
  const phase = phaseOf(feature, now);
  const series = L.events.series(feature);
  const where = L.events.where(feature);
  const nothingAhead = list.length === 0;
  const T = L.events;
  return (
    <section className={styles.sec}>
      <div className="wrap">
        <Head L={L} title={nothingAhead ? T.titleNone : T.title} lead={nothingAhead ? T.leadNone : T.lead} href="/events" more={T.all} />
        <div className={styles.evGrid}>
          <Link href={eventHref(feature.slug)} className={`${styles.panel} ${styles.lift} ${styles.feature}`}>
            <Cover src={feature.coverUrl} label={T.photo} className={styles.featureCover} />
            <div className={styles.featureBody}>
              <span className={`${styles.tag} ${phase === 'ongoing' ? styles.tagOk : ''}`}>
                <span className={styles.dot} />
                {T.state(feature, phase, false)}
                {T.type(feature)}
              </span>
              <h3>{T.name(feature)}</h3>
              <span className={styles.meta}>
                <Icon name="calendar" size={16} />
                {T.when(feature)}
              </span>
              {series && (
                <span className={styles.meta}>
                  <Icon name="layers" size={16} />
                  {series}
                </span>
              )}
              {where && (
                <span className={styles.meta}>
                  <Icon name={feature.isOnline ? 'online' : 'pin'} size={16} />
                  {where}
                </span>
              )}
              <div className={styles.featureFoot}>
                {phase === 'past' ? <span /> : <span className={T.free(feature) ? styles.free : styles.price}>{T.price(feature)}</span>}
                <span className={styles.more}>
                  {phase === 'past'
                    ? T.report
                    : phase === 'ongoing' && feature.eventType === 'competition'
                      ? T.liveResults
                      : feature.registration.state === 'walk_in'
                        ? T.details
                        : T.detailsRegister}
                  <Icon name={L.forward} size={16} />
                </span>
              </div>
            </div>
          </Link>
          <div className={styles.evList}>
            {rest.map((e) => (
              <EventRow key={e.id} L={L} e={e} now={now} />
            ))}
            {recent && <EventRow L={L} e={recent} now={now} held />}
            <ButtonLink href="/events" variant="secondary" className={styles.calBtn}>
              {T.calendar}
            </ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}

function EventRow({ L, e, now, held = false }: { L: HomeLocale; e: Ev; now: number; held?: boolean }) {
  const T = L.events;
  const date = cardDate(e);
  const undated = e.seriesOpen && !e.nextSessionAt; // a series whose next part has no date yet
  const where = T.where(e);
  return (
    <Link href={eventHref(e.slug)} className={`${styles.panel} ${styles.lift} ${styles.evRow}`}>
      <span className={styles.date} aria-hidden="true">
        <b>{undated ? T.undated[0] : T.day(date)}</b>
        <i>{undated ? T.undated[1] : T.month(date)}</i>
      </span>
      <span className={styles.evText}>
        <span className={`${styles.tag} ${held ? '' : styles.tagBrand}`}>
          <span className={styles.dot} />
          {T.state(e, phaseOf(e, now), held)}
          {(!held && T.series(e)) || T.type(e)}
        </span>
        <strong>{T.name(e)}</strong>
        <span className={styles.meta}>
          {where && (
            <>
              <Icon name={e.isOnline ? 'online' : 'pin'} size={15} />
              {where}
            </>
          )}
          <span className="sr-only">
            {L.sep}
            {undated ? T.when(e) : T.dateText(date)}
          </span>
        </span>
        {held ? <span className={styles.more}>{T.report}</span> : <span className={T.free(e) ? styles.free : styles.price}>{T.price(e)}</span>}
      </span>
    </Link>
  );
}

function Membership({ L, elections }: { L: HomeLocale; elections: boolean }) {
  const T = L.membership;
  const perks = T.perks.filter((p) => elections || !p.vote).slice(0, 4);
  return (
    <section className={`navy ${styles.sec}`} aria-labelledby="join">
      <div className={`wrap ${styles.joinGrid}`}>
        <div>
          <h2 id="join" className={styles.joinTitle}>
            {T.title}
          </h2>
          <p className={styles.lead}>{T.lead}</p>
          <ul className={styles.perks}>
            {perks.map((p) => (
              <li key={p.title}>
                <Icon name={p.icon} size={20} />
                <div>
                  <h3>{p.title}</h3>
                  <p>{p.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className={`${styles.panel} ${styles.steps}`}>
          <h3>{T.stepsTitle}</h3>
          <ol>
            {T.steps.map((x, i) => (
              <li key={x.t}>
                <span className="mono">{L.num(i + 1)}</span>
                <div>
                  <strong>{x.t}</strong>
                  <p>{x.d}</p>
                </div>
              </li>
            ))}
          </ol>
          <ButtonLink href="/account/membership" full size="lg">
            {T.apply}
          </ButtonLink>
          <p className={styles.small}>{T.note}</p>
        </div>
      </div>
    </section>
  );
}

function Courses({ L, list }: { L: HomeLocale; list: CourseCard[] }) {
  const T = L.courses;
  return (
    <section className={styles.sec}>
      <div className="wrap">
        <Head L={L} title={T.title} lead={T.lead} href="/courses" more={T.all} />
        <ul className={styles.courses}>
          {list.map((c) => {
            const facts = T.facts(c);
            const people = T.people(c);
            return (
              <li key={c.id}>
                <Link href={`/courses/${encodeURIComponent(c.slug)}`} className={styles.course}>
                  <span className={styles.thumb}>
                    <Cover src={c.coverUrl} label="" className={styles.thumbCover} />
                    <span className={styles.playIcon} aria-hidden="true">
                      <Icon name="play" size={16} />
                    </span>
                  </span>
                  <span className={styles.courseText}>
                    {facts && <span className={styles.facts}>{facts}</span>}
                    <strong>{T.name(c)}</strong>
                    {people.length > 0 && <span className={styles.muted}>{people.join(L.lang === 'fa' ? '، ' : ', ')}</span>}
                  </span>
                  <span className={styles.coursePrice}>
                    {c.memberPrice !== null && T.isFree(c.memberPrice) ? (
                      <b className={styles.free}>{T.freeForMembers}</b>
                    ) : (
                      <b className={T.isFree(c.price) ? styles.free : undefined}>{T.isFree(c.price) ? T.free : T.money(c.price)}</b>
                    )}
                    {c.listPrice && BigInt(c.listPrice) > BigInt(c.price) && <s>{T.money(c.listPrice)}</s>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <p className={styles.note}>
          <Icon name="shield" size={16} />
          {T.note}
        </p>
      </div>
    </section>
  );
}

function Election({ L, list, now }: { L: HomeLocale; list: ElectionCard[]; now: number }) {
  const T = L.election;
  const e = list.find((x) => x.phase === 'voting') ?? list.find((x) => x.phase === 'candidacy');
  if (!e) return null;
  const voting = e.phase === 'voting';
  const to = voting ? e.votingEndsAt : e.candidacyClosesAt;
  if (!to || new Date(to).getTime() <= now) return null;
  return (
    <section className={styles.sec} aria-labelledby="election">
      <div className="wrap">
        <div className={`${styles.panel} ${styles.election}`}>
          <div>
            <span className={`${styles.tag} ${styles.tagOk}`}>
              <span className={styles.dot} />
              {T.tag(voting)}
            </span>
            <h2 id="election">{T.name(e)}</h2>
            <p>{T.text(e, voting)}</p>
            <div className={styles.cta}>
              <ButtonLink href={`/elections/${encodeURIComponent(e.slug)}`}>{T.go(voting)}</ButtonLink>
              <ButtonLink href={`/elections/${encodeURIComponent(e.slug)}#candidates`} variant="secondary">
                {T.candidates}
              </ButtonLink>
            </div>
          </div>
          <div className={styles.electionTimer}>
            <span>{T.until(voting)}</span>
            <Countdown to={to} seconds en={L.lang === 'en'} label={T.until(voting)} />
          </div>
        </div>
      </div>
    </section>
  );
}

function News({ L, list }: { L: HomeLocale; list: PostCard[] }) {
  const T = L.news;
  const [top, ...rest] = list; // homeData puts the pinned (featured) post first
  const summary = T.summary(top);
  return (
    <section className={styles.sec}>
      <div className="wrap">
        <Head L={L} title={T.title} href="/news" more={T.all} />
        <div className={styles.newsGrid}>
          <Link href={`/news/${encodeURIComponent(top.slug)}`} className={styles.newsTop}>
            <Cover src={top.coverUrl} label={T.photo} className={styles.newsCover} />
            <span className={styles.newsLine}>{T.line(top)}</span>
            <h3>{T.name(top)}</h3>
            {summary && <p>{summary}</p>}
          </Link>
          {rest.length > 0 && (
            <ul className={styles.newsList}>
              {rest.slice(0, 3).map((p) => (
                <li key={p.id}>
                  <Link href={`/news/${encodeURIComponent(p.slug)}`}>
                    <span className={styles.newsLine}>{T.line(p)}</span>
                    <strong>{T.name(p)}</strong>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

function Publications({ L, magazine, podcast }: { L: HomeLocale; magazine: HomeData['magazine']; podcast: HomeData['podcast'] }) {
  const T = L.publications;
  const issueText = magazine && T.issueText(magazine);
  const episodeText = podcast && T.episodeText(podcast);
  return (
    <section className={styles.sec}>
      <div className="wrap">
        <Head L={L} title={T.title(magazine, podcast)} lead={T.lead} href="/publications" more={T.archive} />
        <div className={styles.pubGrid}>
          {magazine && (
            <article className={`${styles.panel} ${styles.mag}`}>
              {/* the cover repeats the title's link below: one stop for keyboards and screen readers, not two */}
              <Link
                href={`/publications/${encodeURIComponent(magazine.pub.slug)}/${encodeURIComponent(magazine.issue.slug)}`}
                className={styles.magCover}
                aria-hidden="true"
                tabIndex={-1}
              >
                {magazine.issue.coverUrl ? (
                  <img src={magazine.issue.coverUrl} alt="" loading="lazy" />
                ) : (
                  <span className={styles.magArt} aria-hidden="true">
                    <small>{T.magArt}</small>
                    <b className={L.lang === 'en' ? own.magName : undefined}>{T.magName(magazine)}</b>
                    <span className="mono" dir="ltr">
                      No. {magazine.issue.issueNumber}
                      {magazine.issue.publishedAt && `${L.sep}${T.year(magazine.issue.publishedAt)}`}
                    </span>
                  </span>
                )}
              </Link>
              <div className={styles.pubText}>
                <span className={styles.tag}>{T.magTag(magazine)}</span>
                <h3>
                  <Link href={`/publications/${encodeURIComponent(magazine.pub.slug)}/${encodeURIComponent(magazine.issue.slug)}`}>
                    {T.issueTitle(magazine) ?? T.magLabel(magazine)}
                  </Link>
                </h3>
                {issueText && <p>{issueText}</p>}
                <div className={styles.pubLinks}>
                  {magazine.issue.pdfUrl && (
                    <a href={downloadHref(magazine.issue.slug)} className={styles.more} target="_blank" rel="noopener">
                      {T.download}
                      <Icon name="download" size={16} />
                    </a>
                  )}
                  <Link href={`/publications/${encodeURIComponent(magazine.pub.slug)}`} className={styles.more}>
                    {T.allIssues}
                    <Icon name={L.forward} size={16} />
                  </Link>
                </div>
              </div>
            </article>
          )}
          {podcast && (
            <article className={`${styles.panel} ${styles.pod}`}>
              <span className={styles.tag}>{T.podTag(podcast)}</span>
              <h3>
                <Link href={`/publications/${encodeURIComponent(podcast.pub.slug)}/${encodeURIComponent(podcast.episode.slug)}`}>{T.episodeTitle(podcast)}</Link>
              </h3>
              {episodeText && <p>{episodeText}</p>}
              <PodcastPlayer
                src={podcast.episode.audioUrl}
                duration={podcast.episode.durationSeconds}
                title={T.episodeTitle(podcast)}
                slug={podcast.episode.slug}
                en={L.lang === 'en'}
              />
              {L.lang === 'fa' && podcast.episode.durationSeconds && <span className="sr-only">مدت: {duration(podcast.episode.durationSeconds)}</span>}
            </article>
          )}
        </div>
      </div>
    </section>
  );
}

function Team({ L, list }: { L: HomeLocale; list: TeamMember[] }) {
  const T = L.team;
  return (
    <section className={styles.sec}>
      <div className="wrap">
        <Head L={L} title={T.title} lead={T.lead} href="/about#council" more={T.all} />
        <ul className={styles.team}>
          {list.slice(0, 5).map((m) => (
            <li key={m.id}>
              <Cover src={m.photoUrl} alt={T.name(m)} label={T.photo} className={styles.teamPhoto} />
              <strong>{T.name(m)}</strong>
              <span>{T.position(m)}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Sponsors({ L, list }: { L: HomeLocale; list: HomeData['sponsors'] }) {
  const T = L.sponsors;
  return (
    <section className={`navy ${styles.sec}`} aria-labelledby="sponsor">
      <div className={`wrap ${styles.sponsorGrid}`}>
        <div>
          <h2 id="sponsor" className={styles.joinTitle}>
            {T.title}
          </h2>
          <p className={styles.lead}>{T.lead}</p>
          <div className={styles.cta}>
            <ButtonLink href="/partnership" size="lg">
              {T.deck}
            </ButtonLink>
            <ButtonLink href="/partnership#packages" variant="secondary" size="lg">
              {T.packages}
            </ButtonLink>
          </div>
        </div>
        {list.length > 0 && (
          <ul className={styles.logos} aria-label={T.label}>
            {list.slice(0, 6).map((sp) => (
              <li key={sp.id}>
                {sp.website ? (
                  <a href={sp.website} target="_blank" rel="noopener noreferrer sponsored" title={T.name(sp)}>
                    {sp.logoUrl ? <img src={sp.logoUrl} alt={T.name(sp)} loading="lazy" /> : <span dir="auto">{T.name(sp)}</span>}
                  </a>
                ) : sp.logoUrl ? (
                  <img src={sp.logoUrl} alt={T.name(sp)} loading="lazy" />
                ) : (
                  <span dir="auto">{T.name(sp)}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function Verify({ L, prefix }: { L: HomeLocale; prefix: string }) {
  const T = L.verify;
  return (
    <section className={styles.verify} aria-labelledby="verify">
      <div className={`wrap ${styles.verifyGrid}`}>
        <div>
          <h2 id="verify">{T.title}</h2>
          <p>{T.text}</p>
        </div>
        <form action="/certificates" className={styles.verifyForm}>
          <label htmlFor="cert-code" className="sr-only">
            {T.label}
          </label>
          <input id="cert-code" name="code" dir="ltr" className="mono" placeholder={`${prefix}000000`} required maxLength={40} autoComplete="off" spellCheck={false} />
          <button type="submit">{T.button}</button>
        </form>
      </div>
    </section>
  );
}

function OrgJsonLd({ email, links }: { email: string; links: string[] }) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'انجمن علمی دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز',
    alternateName: 'IEEE Student Branch, University of Tabriz',
    url: SITE_URL,
    logo: `${SITE_URL}/brand/logo.svg`,
    ...(email ? { email } : {}),
    ...(links.length ? { sameAs: links } : {}),
    parentOrganization: { '@type': 'Organization', name: 'IEEE', url: 'https://www.ieee.org' },
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
