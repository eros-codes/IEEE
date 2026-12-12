import type { Metadata } from 'next';
import Link from 'next/link';
import { homeData, setting } from '@/lib/content';
import type { CourseCard, ElectionCard, EventCard as Ev, PostCard, TeamMember } from '@/lib/content-types';
import { LEVEL_EN, en, enDate, enDay, enMonth, enToman, enYear, hasPersian, isFreeAmount, priceLabelEn, seriesLineEn, typeLineEn, whenLineEn } from '@/lib/en';
import { cardDate, eventHref, liveNow, phaseOf } from '@/lib/events';
import { downloadHref } from '@/lib/publications';
import { Banner } from '@/components/home/Banner';
import { BANNER_ART } from '@/components/home/bannerArt';
import { boardMarkup, boardScreens } from '@/components/home/board';
import { Countdown } from '@/components/home/Countdown';
import { PodcastPlayer } from '@/components/home/PodcastPlayer';
import { ButtonLink } from '@/components/ui/Button';
import { Cover } from '@/components/ui/Cover';
import { Icon, type IconName } from '@/components/ui/Icon';
import styles from '../(site)/home.module.css';
import own from './en.module.css';
import { renderTime } from '@/lib/render-time';

/** Same data and cache as the Persian home page (rebuilt every 5 minutes and when the admin publishes). */
export const revalidate = 300;

const NAME = 'IEEE Student Branch, University of Tabriz';
export const metadata: Metadata = {
  title: { absolute: NAME },
  description: 'Workshops, conferences, competitions and video courses from the IEEE Student Branch at the University of Tabriz, Iran. Membership is free for all students.',
  alternates: { canonical: '/en', languages: { fa: '/', en: '/en', 'x-default': '/' } },
  openGraph: { locale: 'en_US', alternateLocale: 'fa_IR', siteName: NAME, title: NAME, url: '/en' },
};

// the arrow that points "forward" in a left-to-right page
const NEXT: IconName = 'arrowBack';

/**
 * The English landing. Everything else on the site is in Persian, so its links lead to the Persian pages. Items are
 * shown only when the admin has filled in their English text: the page never mixes in Persian titles.
 */
export default async function EnglishHome() {
  const d = await homeData();
  const now = renderTime();
  const s = d.settings;
  const founded = setting(s, 'site.founded_year');
  const members = Number(setting(s, 'home.stat_members')) || 0;

  const events = d.upcoming.filter((e) => en(e.titleEn));
  const latestPast = d.latestPast && en(d.latestPast.titleEn) ? d.latestPast : null;
  const courses = d.courses.filter((c) => en(c.titleEn));
  const news = d.news.filter((p) => en(p.titleEn));
  const team = d.team.filter((m) => en(m.fullNameEn) && en(m.positionEn));
  const magazine = d.magazine && en(d.magazine.issue.titleEn) ? d.magazine : null;
  const podcast = d.podcast && en(d.podcast.episode.titleEn) ? d.podcast : null;

  return (
    <div className={own.en}>
      <Hero d={d} now={now} founded={founded} members={members} />
      {d.banner && en(d.banner.titleEn) && (
        <div className={`wrap ${styles.bannerWrap}`}>
          <Banner b={d.banner} en visual={<span className={styles.art} dangerouslySetInnerHTML={{ __html: BANNER_ART }} />} />
        </div>
      )}
      <Events list={events} past={latestPast} now={now} />
      <Membership />
      {courses.length > 0 && <Courses list={courses} />}
      <Election list={d.elections} now={now} />
      {news.length > 0 && <News list={news} />}
      {(magazine || podcast) && <Publications magazine={magazine} podcast={podcast} />}
      {team.length > 0 && <Team list={team} />}
      <Sponsors list={d.sponsors} />
      <Verify prefix={setting(s, 'certificate.code_prefix', 'TBZ_')} />
    </div>
  );
}

/** Jalali founding year (e.g. 1388) → Gregorian (2009); a Gregorian year passes through. */
const gregorian = (y: string) => {
  const n = Number(y);
  return n > 1300 && n < 1500 ? n + 621 : n || null;
};

function Hero({ d, now, founded, members }: { d: Awaited<ReturnType<typeof homeData>>; now: number; founded: string; members: number }) {
  const next = d.upcoming.find((e) => new Date(e.startsAt).getTime() > now) ?? d.upcoming[0];
  const since = gregorian(founded);
  const achievements = d.achievements.filter((a) => en(a.rankLabelEn) || en(a.titleEn)).slice(0, 3);

  return (
    <section className={`navy ${styles.hero}`}>
      <div className="wrap">
        <div className={styles.heroGrid}>
          <div className={styles.heroText}>
            <h1 className={styles.enter} style={{ ['--d' as string]: '.08s' }}>
              <span className={styles.brand}>IEEE</span> Student Branch
              <br />
              University of Tabriz
            </h1>
            <p className={`${styles.lead} ${styles.enter}`} style={{ ['--d' as string]: '.16s' }}>
              {since ? `Since ${since}, e` : 'E'}lectrical and computer engineering students in Tabriz have run workshops, entered competitions and built their first projects here.
              Membership is free.
            </p>
            <div className={`${styles.cta} ${styles.enter}`} style={{ ['--d' as string]: '.24s' }}>
              <ButtonLink href="/account/membership" size="lg">
                Apply for free membership
              </ButtonLink>
              <ButtonLink href="/about" variant="secondary" size="lg">
                About the branch
              </ButtonLink>
            </div>
          </div>
          <div className={`${styles.board} ${styles.enter}`} style={{ ['--d' as string]: '.1s' }}>
            <svg
              role="img"
              aria-label="The branch's circuit board; its screens show the next event and the member count"
              viewBox="0 0 560 480"
              direction="ltr"
              className={styles.circuit}
              dangerouslySetInnerHTML={{ __html: boardMarkup(boardScreens(next, now, founded, members)) }}
            />
          </div>
        </div>

        {achievements.length > 0 && (
          <div className={styles.awards}>
            <div className={styles.awardsHead}>
              <h2>Recent recognition</h2>
              <Link className={styles.more} href="/achievements">
                All
                <Icon name={NEXT} size={16} />
              </Link>
            </div>
            <ul className={styles.awardGrid}>
              {achievements.map((a) => {
                const rank = en(a.rankLabelEn);
                const where = a.competitionName && !hasPersian(a.competitionName) ? a.competitionName : rank ? en(a.titleEn) : null;
                return (
                  <li key={a.id} className={styles.award}>
                    <span className={styles.awardIcon} aria-hidden="true">
                      <Icon name="award" size={20} />
                    </span>
                    <span className={styles.awardText}>
                      <strong>{rank ?? en(a.titleEn)}</strong>
                      {where && where !== (rank ?? en(a.titleEn)) && <span className={styles.awardWhere}>{where}</span>}
                      {a.achievedAt && <span className={styles.awardYear}>{enYear(a.achievedAt)}</span>}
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

function Head({ title, lead, href, more }: { title: string; lead?: string; href?: string; more?: string }) {
  return (
    <div className={styles.head}>
      <div>
        <h2>{title}</h2>
        {lead && <p>{lead}</p>}
      </div>
      {href && (
        <Link className={styles.more} href={href}>
          {more}
          <Icon name={NEXT} size={16} />
        </Link>
      )}
    </div>
  );
}

/** Same rules as the Persian home page: next session first, a live one in the big card, the latest event held to close the list. */
function Events({ list, past, now }: { list: Ev[]; past: Ev | null; now: number }) {
  const active = list.filter((e) => e.status !== 'cancelled'); // a cancelled event never takes the big card
  const feature = active.find((e) => liveNow(e, now)) ?? active.find((e) => e.isFeatured) ?? active[0] ?? list[0] ?? past;
  if (!feature) return null;
  const rest = list.filter((e) => e !== feature).slice(0, 3);
  const recent = past && past !== feature && rest.length < 3 ? past : null;
  const phase = phaseOf(feature, now);
  const series = seriesLineEn(feature);
  const nothingAhead = list.length === 0;
  const where = (e: Ev) => (e.isOnline ? 'Online' : en(e.venueEn));
  return (
    <section className={styles.sec}>
      <div className="wrap">
        <Head
          title={nothingAhead ? 'Our latest event' : 'Where to be this month'}
          lead={
            nothingAhead
              ? 'Nothing coming up right now; here is the report and photos from our latest event.'
              : 'Workshops, conferences and competitions open for registration — many are free for members.'
          }
          href="/events"
          more="All events"
        />
        <div className={styles.evGrid}>
          <Link href={eventHref(feature.slug)} className={`${styles.panel} ${styles.lift} ${styles.feature}`}>
            <Cover src={feature.coverUrl} label="Event photo" className={styles.featureCover} />
            <div className={styles.featureBody}>
              <span className={`${styles.tag} ${phase === 'ongoing' ? styles.tagOk : ''}`}>
                <span className={styles.dot} />
                {phase === 'past'
                  ? 'Held · '
                  : phase === 'cancelled'
                    ? 'Cancelled · '
                    : phase === 'ongoing'
                      ? 'Happening now · '
                      : feature.registration.state === 'open'
                        ? 'Registration open · '
                        : feature.registration.state === 'walk_in'
                          ? 'Free entry · '
                          : ''}
                {typeLineEn(feature)}
              </span>
              <h3>{en(feature.titleEn)}</h3>
              <span className={styles.meta}>
                <Icon name="calendar" size={16} />
                {whenLineEn(feature)}
              </span>
              {series && (
                <span className={styles.meta}>
                  <Icon name="layers" size={16} />
                  {series}
                </span>
              )}
              {where(feature) && (
                <span className={styles.meta}>
                  <Icon name={feature.isOnline ? 'online' : 'pin'} size={16} />
                  {where(feature)}
                </span>
              )}
              <div className={styles.featureFoot}>
                {phase === 'past' ? <span /> : <span className={isFreeAmount(feature.price) ? styles.free : styles.price}>{priceLabelEn(feature)}</span>}
                <span className={styles.more}>
                  {phase === 'past'
                    ? 'Report & photos'
                    : phase === 'ongoing' && feature.eventType === 'competition'
                      ? 'Live results'
                      : feature.registration.state === 'walk_in'
                        ? 'Details'
                        : 'Details & registration'}
                  <Icon name={NEXT} size={16} />
                </span>
              </div>
            </div>
          </Link>
          <div className={styles.evList}>
            {rest.map((e) => (
              <EventRow key={e.id} e={e} where={where(e)} />
            ))}
            {recent && <EventRow e={recent} where={where(recent)} held />}
            <ButtonLink href="/events" variant="secondary" className={styles.calBtn}>
              Full event calendar
            </ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}

function EventRow({ e, where, held = false }: { e: Ev; where: string | null | undefined; held?: boolean }) {
  const date = cardDate(e);
  const undated = e.seriesOpen && !e.nextSessionAt; // a series whose next part has no date yet
  return (
    <Link href={eventHref(e.slug)} className={`${styles.panel} ${styles.lift} ${styles.evRow}`}>
      <span className={styles.date} aria-hidden="true">
        <b>{undated ? '?' : enDay(date)}</b>
        <i>{undated ? 'TBA' : enMonth(date)}</i>
      </span>
      <span className={styles.evText}>
        <span className={`${styles.tag} ${held ? '' : styles.tagBrand}`}>
          <span className={styles.dot} />
          {held
            ? 'Held · '
            : e.status === 'cancelled'
              ? 'Cancelled · '
              : e.registration.state === 'open'
                ? 'Registration open · '
                : e.registration.state === 'walk_in'
                  ? 'Free entry · '
                  : ''}
          {(!held && seriesLineEn(e)) || typeLineEn(e)}
        </span>
        <strong>{en(e.titleEn)}</strong>
        <span className={styles.meta}>
          {where && (
            <>
              <Icon name={e.isOnline ? 'online' : 'pin'} size={15} />
              {where}
            </>
          )}
          <span className="sr-only"> · {undated ? whenLineEn(e) : enDate(date)}</span>
        </span>
        {held ? <span className={styles.more}>Report &amp; photos</span> : <span className={isFreeAmount(e.price) ? styles.free : styles.price}>{priceLabelEn(e)}</span>}
      </span>
    </Link>
  );
}

const PERKS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'ticketIn', title: 'Member discounts', text: 'On events and courses, plus early registration.' },
  { icon: 'users', title: 'A vote', text: 'In council elections, and the chance to run for a committee seat.' },
  { icon: 'shield', title: 'Verifiable certificates', text: 'Certificates with a verification code, ready for your CV.' },
  { icon: 'bell', title: 'News first', text: 'Calls, internships and competitions before they go public.' },
];
const STEPS = [
  { t: 'Sign up with your phone number', d: 'We text you a verification code.' },
  { t: 'Complete your study profile', d: 'University, major and city — two minutes.' },
  { t: 'Approval by the branch', d: 'Usually within 48 hours; we text you the result.' },
];

function Membership() {
  return (
    <section className={`navy ${styles.sec}`} aria-labelledby="join">
      <div className={`wrap ${styles.joinGrid}`}>
        <div>
          <h2 id="join" className={styles.joinTitle}>
            Membership is free
            <br />
            and takes two minutes
          </h2>
          <p className={styles.lead}>Members get discounts on events and courses, and a say in how the branch is run.</p>
          <ul className={styles.perks}>
            {PERKS.map((p) => (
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
          <h3>Three steps to join</h3>
          <ol>
            {STEPS.map((x, i) => (
              <li key={x.t}>
                <span className="mono">{i + 1}</span>
                <div>
                  <strong>{x.t}</strong>
                  <p>{x.d}</p>
                </div>
              </li>
            ))}
          </ol>
          <ButtonLink href="/account/membership" full size="lg">
            Apply for free membership
          </ButtonLink>
          <p className={styles.small}>Open to all students, including those outside the University of Tabriz</p>
        </div>
      </div>
    </section>
  );
}

function Courses({ list }: { list: CourseCard[] }) {
  return (
    <section className={styles.sec}>
      <div className="wrap">
        <Head title="Learn on your own schedule" lead="Video courses from university and industry instructors." href="/courses" more="All courses" />
        <ul className={styles.courses}>
          {list.map((c) => {
            const hours = c.seconds ? Math.max(1, Math.round(c.seconds / 3600)) : 0;
            const facts = [c.level && LEVEL_EN[c.level], hours && `${hours} ${hours === 1 ? 'hr' : 'hrs'}`, c.lessons && `${c.lessons} ${c.lessons === 1 ? 'lesson' : 'lessons'}`]
              .filter(Boolean)
              .join(' · ');
            const people = c.instructors.map((i) => en(i.fullNameEn)).filter(Boolean);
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
                    <strong>{en(c.titleEn)}</strong>
                    {people.length > 0 && <span className={styles.muted}>{people.join(', ')}</span>}
                  </span>
                  <span className={styles.coursePrice}>
                    {c.memberPrice !== null && isFreeAmount(c.memberPrice) ? (
                      <b className={styles.free}>Free for members</b>
                    ) : (
                      <b className={isFreeAmount(c.price) ? styles.free : undefined}>{isFreeAmount(c.price) ? 'Free' : enToman(c.price)}</b>
                    )}
                    {c.listPrice && BigInt(c.listPrice) > BigInt(c.price) && <s>{enToman(c.listPrice)}</s>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <p className={styles.note}>
          <Icon name="shield" size={16} />
          Every course ends with an exam and a certificate you can verify online. Course videos are in Persian unless marked otherwise.
        </p>
      </div>
    </section>
  );
}

function Election({ list, now }: { list: ElectionCard[]; now: number }) {
  const e = list.find((x) => x.phase === 'voting') ?? list.find((x) => x.phase === 'candidacy');
  if (!e) return null;
  const voting = e.phase === 'voting';
  const to = voting ? e.votingEndsAt : e.candidacyClosesAt;
  if (!to || new Date(to).getTime() <= now) return null;
  const who = e.membersOnly ? 'Approved members' : 'Everyone with an account';
  return (
    <section className={styles.sec} aria-labelledby="election">
      <div className="wrap">
        <div className={`${styles.panel} ${styles.election}`}>
          <div>
            <span className={`${styles.tag} ${styles.tagOk}`}>
              <span className={styles.dot} />
              {voting ? 'Voting is open' : 'Candidacy is open'}
            </span>
            <h2 id="election">{en(e.titleEn) ?? 'Central council election'}</h2>
            <p>
              {voting
                ? `${who} can vote for up to ${e.maxChoices} ${e.maxChoices === 1 ? 'candidate' : 'candidates'}. The ballot is fully secret.`
                : `${e.seats} council ${e.seats === 1 ? 'seat is' : 'seats are'} open; ${e.membersOnly ? 'members' : 'anyone'} can stand as a candidate.`}
            </p>
            <div className={styles.cta}>
              <ButtonLink href={`/elections/${encodeURIComponent(e.slug)}`}>{voting ? 'Vote now' : 'Stand as a candidate'}</ButtonLink>
              <ButtonLink href={`/elections/${encodeURIComponent(e.slug)}#candidates`} variant="secondary">
                Meet the candidates
              </ButtonLink>
            </div>
          </div>
          <div className={styles.electionTimer}>
            <span>{voting ? 'Until voting closes' : 'Until candidacy closes'}</span>
            <Countdown to={to} seconds en label={voting ? 'Until voting closes' : 'Until candidacy closes'} />
          </div>
        </div>
      </div>
    </section>
  );
}

function News({ list }: { list: PostCard[] }) {
  const [top, ...rest] = list; // homeData puts the pinned (featured) post first
  const line = (p: PostCard) => [en(p.category?.nameEn), p.publishedAt && enDate(p.publishedAt)].filter(Boolean).join(' · ');
  return (
    <section className={styles.sec}>
      <div className="wrap">
        <Head title="What's happening" href="/news" more="All news" />
        <div className={styles.newsGrid}>
          <Link href={`/news/${encodeURIComponent(top.slug)}`} className={styles.newsTop}>
            <Cover src={top.coverUrl} label="News photo" className={styles.newsCover} />
            <span className={styles.newsLine}>{line(top)}</span>
            <h3>{en(top.titleEn)}</h3>
            {en(top.summaryEn) && <p>{en(top.summaryEn)}</p>}
          </Link>
          {rest.length > 0 && (
            <ul className={styles.newsList}>
              {rest.slice(0, 3).map((p) => (
                <li key={p.id}>
                  <Link href={`/news/${encodeURIComponent(p.slug)}`}>
                    <span className={styles.newsLine}>{line(p)}</span>
                    <strong>{en(p.titleEn)}</strong>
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

type Home = Awaited<ReturnType<typeof homeData>>;

function Publications({ magazine, podcast }: { magazine: Home['magazine']; podcast: Home['podcast'] }) {
  const mag = magazine ? (en(magazine.pub.nameEn) ?? 'our magazine') : null;
  const pod = podcast ? (en(podcast.pub.nameEn) ?? 'our podcast') : null;
  const title = mag && pod ? `Read ${mag}, listen to ${pod}` : mag ? `Read ${mag}` : `Listen to ${pod}`;
  return (
    <section className={styles.sec}>
      <div className="wrap">
        <Head title={title} lead="The branch's quarterly magazine and podcast — students on science, industry and careers (in Persian)." href="/publications" more="Archive" />
        <div className={styles.pubGrid}>
          {magazine && (
            <article className={`${styles.panel} ${styles.mag}`}>
              <Link
                href={`/publications/${encodeURIComponent(magazine.pub.slug)}/${encodeURIComponent(magazine.issue.slug)}`}
                className={styles.magCover}
                aria-label={`${mag} issue ${magazine.issue.issueNumber}`}
              >
                {magazine.issue.coverUrl ? (
                  <img src={magazine.issue.coverUrl} alt="" loading="lazy" />
                ) : (
                  <span className={styles.magArt} aria-hidden="true">
                    <small>IEEE Tabriz science magazine</small>
                    <b className={own.magName}>{mag}</b>
                    <span className="mono" dir="ltr">
                      No. {magazine.issue.issueNumber}
                      {magazine.issue.publishedAt && ` · ${enYear(magazine.issue.publishedAt)}`}
                    </span>
                  </span>
                )}
              </Link>
              <div className={styles.pubText}>
                <span className={styles.tag}>
                  {mag} · Issue {magazine.issue.issueNumber}
                </span>
                <h3>{en(magazine.issue.titleEn)}</h3>
                {en(magazine.issue.descriptionEn) && <p>{en(magazine.issue.descriptionEn)}</p>}
                <div className={styles.pubLinks}>
                  {magazine.issue.pdfUrl && (
                    <a href={downloadHref(magazine.issue.slug)} className={styles.more} target="_blank" rel="noopener">
                      Download PDF
                      <Icon name="download" size={16} />
                    </a>
                  )}
                  <Link href={`/publications/${encodeURIComponent(magazine.pub.slug)}`} className={styles.more}>
                    All issues
                    <Icon name={NEXT} size={16} />
                  </Link>
                </div>
              </div>
            </article>
          )}
          {podcast && (
            <article className={`${styles.panel} ${styles.pod}`}>
              <span className={styles.tag}>
                {pod} podcast · Episode {podcast.episode.episodeNumber}
              </span>
              <h3>
                <Link href={`/publications/${encodeURIComponent(podcast.pub.slug)}/${encodeURIComponent(podcast.episode.slug)}`}>{en(podcast.episode.titleEn)}</Link>
              </h3>
              {en(podcast.episode.descriptionEn) && <p>{en(podcast.episode.descriptionEn)}</p>}
              <PodcastPlayer src={podcast.episode.audioUrl} duration={podcast.episode.durationSeconds} title={en(podcast.episode.titleEn) ?? ''} slug={podcast.episode.slug} en />
            </article>
          )}
        </div>
      </div>
    </section>
  );
}

function Team({ list }: { list: TeamMember[] }) {
  return (
    <section className={styles.sec}>
      <div className="wrap">
        <Head title="The people behind the branch" lead="This year's council — message them directly with any question." href="/about#council" more="All" />
        <ul className={styles.team}>
          {list.slice(0, 5).map((m) => (
            <li key={m.id}>
              <Cover src={m.photoUrl} alt={en(m.fullNameEn) ?? ''} label="Photo" className={styles.teamPhoto} />
              <strong>{en(m.fullNameEn)}</strong>
              <span>{en(m.positionEn)}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Sponsors({ list }: { list: Home['sponsors'] }) {
  const name = (sp: Home['sponsors'][number]) => en(sp.nameEn) ?? sp.nameFa;
  return (
    <section className={`navy ${styles.sec}`} aria-labelledby="sponsor">
      <div className={`wrap ${styles.sponsorGrid}`}>
        <div>
          <h2 id="sponsor" className={styles.joinTitle}>
            Put your brand in front
            <br />
            of the best EE students
          </h2>
          <p className={styles.lead}>
            Brand presence at our conferences and competitions, intern hiring and joint industry workshops with electrical and computer engineering students.
          </p>
          <div className={styles.cta}>
            <ButtonLink href="/partnership" size="lg">
              Get the sponsorship deck
            </ButtonLink>
            <ButtonLink href="/partnership#packages" variant="secondary" size="lg">
              Sponsorship packages
            </ButtonLink>
          </div>
        </div>
        {list.length > 0 && (
          <ul className={styles.logos} aria-label="Our sponsors">
            {list.slice(0, 6).map((sp) => (
              <li key={sp.id}>
                {sp.website ? (
                  <a href={sp.website} target="_blank" rel="noopener noreferrer sponsored" title={name(sp)}>
                    {sp.logoUrl ? <img src={sp.logoUrl} alt={name(sp)} loading="lazy" /> : <span dir="auto">{name(sp)}</span>}
                  </a>
                ) : sp.logoUrl ? (
                  <img src={sp.logoUrl} alt={name(sp)} loading="lazy" />
                ) : (
                  <span dir="auto">{name(sp)}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function Verify({ prefix }: { prefix: string }) {
  return (
    <section className={styles.verify} aria-labelledby="verify">
      <div className={`wrap ${styles.verifyGrid}`}>
        <div>
          <h2 id="verify">Got a certificate?</h2>
          <p>Enter its code to check that the branch really issued it.</p>
        </div>
        <form action="/certificates" className={styles.verifyForm}>
          <label htmlFor="cert-code" className="sr-only">
            Certificate code
          </label>
          <input id="cert-code" name="code" dir="ltr" className="mono" placeholder={`${prefix}000000`} required maxLength={40} autoComplete="off" spellCheck={false} />
          <button type="submit">Verify</button>
        </form>
      </div>
    </section>
  );
}
