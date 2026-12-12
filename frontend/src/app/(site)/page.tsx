import type { Metadata } from 'next';
import Link from 'next/link';
import { homeData, setting } from '@/lib/content';
import type { CourseCard, ElectionCard, EventCard as Ev, PostCard, TeamMember } from '@/lib/content-types';
import { LEVEL_LABEL, cardDate, eventHref, liveNow, phaseOf, priceLabel, seriesLine, typeLine, whenLine, PHASE_LABEL } from '@/lib/events';
import { dateShort, dayNum, duration, faDigits, formatJalali, isFree, isoToJalali, monthName, toman } from '@/lib/fa';
import { SITE_URL } from '@/lib/site';
import { Banner } from '@/components/home/Banner';
import { BANNER_ART } from '@/components/home/bannerArt';
import { boardMarkup, boardScreens } from '@/components/home/board';
import { Countdown } from '@/components/home/Countdown';
import { PodcastPlayer } from '@/components/home/PodcastPlayer';
import { downloadHref } from '@/lib/publications';
import { ButtonLink } from '@/components/ui/Button';
import { Cover } from '@/components/ui/Cover';
import { Icon, type IconName } from '@/components/ui/Icon';
import styles from './home.module.css';
import { renderTime } from '@/lib/render-time';

/** Rebuilt at most every 5 minutes, and right away when the admin publishes (cache tags). */
export const revalidate = 300;

export const metadata: Metadata = {
  title: { absolute: 'شاخهٔ دانشجویی IEEE دانشگاه تبریز' },
  description: 'کارگاه، همایش، مسابقه و دوره‌های ویدیویی شاخهٔ دانشجویی IEEE دانشگاه تبریز؛ عضویت رایگان برای همهٔ دانشجوها.',
  alternates: { canonical: '/', languages: { fa: '/', en: '/en', 'x-default': '/' } },
};

export default async function Home() {
  const d = await homeData();
  const now = renderTime();
  const s = d.settings;
  const founded = setting(s, 'site.founded_year');
  const members = Number(setting(s, 'home.stat_members')) || 0;

  return (
    <>
      <OrgJsonLd email={setting(s, 'site.email')} links={[setting(s, 'site.instagram'), setting(s, 'site.telegram')].filter(Boolean)} />
      <Hero d={d} now={now} founded={founded} members={members} />
      {d.banner && (
        <div className={`wrap ${styles.bannerWrap}`}>
          <Banner b={d.banner} visual={<span className={styles.art} dangerouslySetInnerHTML={{ __html: BANNER_ART }} />} />
        </div>
      )}
      <Events list={d.upcoming} past={d.latestPast} now={now} />
      <Membership />
      {d.courses.length > 0 && <Courses list={d.courses} />}
      <Election list={d.elections} now={now} />
      {d.news.length > 0 && <News list={d.news} />}
      {(d.magazine || d.podcast) && <Publications magazine={d.magazine} podcast={d.podcast} />}
      {d.team.length > 0 && <Team list={d.team} />}
      <Sponsors list={d.sponsors} />
      <Verify prefix={setting(s, 'certificate.code_prefix', 'TBZ_')} />
    </>
  );
}

/* ------------------------------------------------------------------ hero */

function Hero({ d, now, founded, members }: { d: Awaited<ReturnType<typeof homeData>>; now: number; founded: string; members: number }) {
  const next = d.upcoming.find((e) => new Date(e.startsAt).getTime() > now) ?? d.upcoming[0];

  return (
    <section className={`navy ${styles.hero}`}>
      <div className="wrap">
        <div className={styles.heroGrid}>
          <div className={styles.heroText}>
            <h1 className={styles.enter} style={{ ['--d' as string]: '.08s' }}>
              شاخهٔ دانشجویی <span className={styles.brand}>IEEE</span>
              <br />
              دانشگاه تبریز
            </h1>
            <p className={`${styles.lead} ${styles.enter}`} style={{ ['--d' as string]: '.16s' }}>
              {founded ? `از ${faDigits(founded)}، ` : ''}دانشجوهای برق و کامپیوتر تبریز اینجا کارگاه برگزار می‌کنن، مسابقه می‌دن و اولین پروژه‌شون رو می‌سازن. عضویت رایگانه.
            </p>
            <div className={`${styles.cta} ${styles.enter}`} style={{ ['--d' as string]: '.24s' }}>
              <ButtonLink href="/account/membership" size="lg">
                درخواست عضویت رایگان
              </ButtonLink>
              <ButtonLink href="/about" variant="secondary" size="lg">
                دربارهٔ شاخه
              </ButtonLink>
            </div>
          </div>
          <div className={`${styles.board} ${styles.enter}`} style={{ ['--d' as string]: '.1s' }}>
            <svg
              role="img"
              aria-label="برد مدار شاخه؛ نمایشگرش رویداد بعدی و تعداد اعضا را نشان می‌دهد"
              viewBox="0 0 560 480"
              direction="ltr"
              className={styles.circuit}
              dangerouslySetInnerHTML={{ __html: boardMarkup(boardScreens(next, now, founded, members)) }}
            />
          </div>
        </div>

        {d.achievements.length > 0 && (
          <div className={styles.awards}>
            <div className={styles.awardsHead}>
              <h2>افتخارات اخیر</h2>
              <Link className={styles.more} href="/achievements">
                همه
                <Icon name="arrowNext" size={16} />
              </Link>
            </div>
            <ul className={styles.awardGrid}>
              {d.achievements.slice(0, 3).map((a) => (
                <li key={a.id} className={styles.award}>
                  <span className={styles.awardIcon} aria-hidden="true">
                    <Icon name="award" size={20} />
                  </span>
                  <span className={styles.awardText}>
                    <strong>{a.rankLabelFa || a.titleFa}</strong>
                    {a.competitionName && (
                      <span dir="auto" className={styles.awardWhere}>
                        {a.competitionName}
                      </span>
                    )}
                    {a.achievedAt && <span className={styles.awardYear}>{formatJalali(a.achievedAt).slice(0, 4)}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ sections */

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
          <Icon name="arrowNext" size={16} />
        </Link>
      )}
    </div>
  );
}

/**
 * What to go to next. The API orders by the next session (a series waiting for the date of its next part goes last).
 * The big card goes to something running right now, else a featured event, else the soonest. When there's room, the
 * latest event held closes the list so its report and photos are one click away; with nothing coming up it's the
 * only one shown.
 */
function Events({ list, past, now }: { list: Ev[]; past: Ev | null; now: number }) {
  const active = list.filter((e) => e.status !== 'cancelled'); // a cancelled event never takes the big card
  const feature = active.find((e) => liveNow(e, now)) ?? active.find((e) => e.isFeatured) ?? active[0] ?? list[0] ?? past;
  if (!feature) return null;
  const rest = list.filter((e) => e !== feature).slice(0, 3);
  const recent = past && past !== feature && rest.length < 3 ? past : null;
  const phase = phaseOf(feature, now);
  const series = seriesLine(feature);
  const nothingAhead = list.length === 0;
  return (
    <section className={styles.sec}>
      <div className="wrap">
        <Head
          title={nothingAhead ? 'آخرین رویداد' : 'این ماه کجا باشی؟'}
          lead={
            nothingAhead ? 'فعلاً رویداد پیش‌رویی نداریم؛ گزارش و عکس‌های آخرین رویداد رو ببین.' : 'کارگاه، همایش و مسابقه‌هایی که ثبت‌نامشون بازه؛ خیلی‌هاشون برای اعضا رایگانن.'
          }
          href="/events"
          more="همهٔ رویدادها"
        />
        <div className={styles.evGrid}>
          <Link href={eventHref(feature.slug)} className={`${styles.panel} ${styles.lift} ${styles.feature}`}>
            <Cover src={feature.coverUrl} label="عکس رویداد" className={styles.featureCover} />
            <div className={styles.featureBody}>
              <span className={`${styles.tag} ${phase === 'ongoing' ? styles.tagOk : ''}`}>
                <span className={styles.dot} />
                {phase === 'ongoing' || phase === 'past' || phase === 'cancelled' ? `${PHASE_LABEL[phase]} · ` : ''}
                {feature.registration.state === 'walk_in' ? 'ورود آزاد · ' : ''}
                {typeLine(feature)}
              </span>
              <h3>{feature.titleFa}</h3>
              <span className={styles.meta}>
                <Icon name="calendar" size={16} />
                {whenLine(feature)}
              </span>
              {series && (
                <span className={styles.meta}>
                  <Icon name="layers" size={16} />
                  {series}
                </span>
              )}
              <span className={styles.meta}>
                <Icon name={feature.isOnline ? 'online' : 'pin'} size={16} />
                {feature.isOnline ? 'آنلاین' : feature.venueFa}
              </span>
              <div className={styles.featureFoot}>
                {phase === 'past' ? <span /> : <span className={isFree(feature.price) ? styles.free : styles.price}>{priceLabel(feature)}</span>}
                <span className={styles.more}>
                  {phase === 'past'
                    ? 'گزارش و عکس‌ها'
                    : phase === 'ongoing' && feature.eventType === 'competition'
                      ? 'نتایج زنده'
                      : feature.registration.state === 'walk_in'
                        ? 'جزئیات'
                        : 'جزئیات و ثبت‌نام'}
                  <Icon name="arrowNext" size={16} />
                </span>
              </div>
            </div>
          </Link>
          <div className={styles.evList}>
            {rest.map((e) => (
              <EventRow key={e.id} e={e} />
            ))}
            {recent && <EventRow e={recent} held />}
            <ButtonLink href="/events" variant="secondary" className={styles.calBtn}>
              تقویم کامل رویدادها
            </ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}

function EventRow({ e, held = false }: { e: Ev; held?: boolean }) {
  const date = cardDate(e);
  const undated = e.seriesOpen && !e.nextSessionAt; // a series whose next part has no date yet
  return (
    <Link href={eventHref(e.slug)} className={`${styles.panel} ${styles.lift} ${styles.evRow}`}>
      <span className={styles.date} aria-hidden="true">
        <b>{undated ? '؟' : dayNum(date)}</b>
        <i>{undated ? 'به‌زودی' : monthName(date)}</i>
      </span>
      <span className={styles.evText}>
        <span className={`${styles.tag} ${held ? '' : styles.tagBrand}`}>
          <span className={styles.dot} />
          {held
            ? 'برگزار شد · '
            : e.status === 'cancelled'
              ? 'لغو شد · '
              : e.registration.state === 'open'
                ? 'ثبت‌نام باز · '
                : e.registration.state === 'walk_in'
                  ? 'ورود آزاد · '
                  : ''}
          {(!held && seriesLine(e)) || typeLine(e)}
        </span>
        <strong>{e.titleFa}</strong>
        <span className={styles.meta}>
          <Icon name={e.isOnline ? 'online' : 'pin'} size={15} />
          {e.isOnline ? 'آنلاین' : e.venueFa}
          <span className="sr-only"> · {undated ? whenLine(e) : dateShort(date)}</span>
        </span>
        {held ? <span className={styles.more}>گزارش و عکس‌ها</span> : <span className={isFree(e.price) ? styles.free : styles.price}>{priceLabel(e)}</span>}
      </span>
    </Link>
  );
}

const PERKS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'ticketIn', title: 'تخفیف اعضا', text: 'روی رویدادها و دوره‌ها، و ثبت‌نام زودتر از بقیه.' },
  { icon: 'users', title: 'حق رأی', text: 'در انتخابات شورای مرکزی و نامزد شدن برای دبیری.' },
  { icon: 'shield', title: 'گواهی معتبر', text: 'گواهی‌هایی با کد استعلام که روی رزومه‌ات می‌شینه.' },
  { icon: 'bell', title: 'خبرها زودتر', text: 'فراخوان‌ها، کارآموزی‌ها و مسابقه‌ها قبل از اعلام عمومی.' },
];
const STEPS = [
  { t: 'ثبت‌نام با شمارهٔ موبایل', d: 'یه کد تأیید برات پیامک می‌شه.' },
  { t: 'تکمیل پروفایل تحصیلی', d: 'دانشگاه، رشته و شهر؛ دو دقیقه.' },
  { t: 'تأیید توسط شاخه', d: 'معمولاً تا ۴۸ ساعت؛ نتیجه پیامک می‌شه.' },
];

function Membership() {
  return (
    <section className={`navy ${styles.sec}`} aria-labelledby="join">
      <div className={`wrap ${styles.joinGrid}`}>
        <div>
          <h2 id="join" className={styles.joinTitle}>
            عضویت رایگانه و دو دقیقه طول می‌کشه
          </h2>
          <p className={styles.lead}>عضو شاخه که بشی، از رویدادها و دوره‌ها با تخفیف استفاده می‌کنی و توی تصمیم‌های شاخه صدا داری.</p>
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
          <h3>سه قدم تا عضویت</h3>
          <ol>
            {STEPS.map((x, i) => (
              <li key={x.t}>
                <span className="mono">{faDigits(i + 1)}</span>
                <div>
                  <strong>{x.t}</strong>
                  <p>{x.d}</p>
                </div>
              </li>
            ))}
          </ol>
          <ButtonLink href="/account/membership" full size="lg">
            درخواست عضویت رایگان
          </ButtonLink>
          <p className={styles.small}>برای همهٔ دانشجوها، حتی بیرون از دانشگاه تبریز</p>
        </div>
      </div>
    </section>
  );
}

function Courses({ list }: { list: CourseCard[] }) {
  return (
    <section className={styles.sec}>
      <div className="wrap">
        <Head title="هر وقت خواستی، یاد بگیر" lead="دوره‌های ویدیویی از مدرس‌های دانشگاه و صنعت." href="/courses" more="همهٔ دوره‌ها" />
        <ul className={styles.courses}>
          {list.map((c) => {
            const hours = c.seconds ? Math.max(1, Math.round(c.seconds / 3600)) : 0;
            const facts = [c.level && LEVEL_LABEL[c.level], hours && `${faDigits(hours)} ساعت`, c.lessons && `${faDigits(c.lessons)} جلسه`].filter(Boolean).join(' · ');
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
                    <strong>{c.titleFa}</strong>
                    {c.instructors.length > 0 && <span className={styles.muted}>{c.instructors.map((i) => i.fullNameFa).join('، ')}</span>}
                  </span>
                  <span className={styles.coursePrice}>
                    {c.memberPrice !== null && isFree(c.memberPrice) ? (
                      <b className={styles.free}>رایگان برای اعضا</b>
                    ) : (
                      <b className={isFree(c.price) ? styles.free : undefined}>{isFree(c.price) ? 'رایگان' : toman(c.price)}</b>
                    )}
                    {c.listPrice && BigInt(c.listPrice) > BigInt(c.price) && <s>{toman(c.listPrice)}</s>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <p className={styles.note}>
          <Icon name="shield" size={16} />
          آخر هر دوره آزمون می‌دی و گواهی با کد استعلام می‌گیری.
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
  return (
    <section className={styles.sec} aria-labelledby="election">
      <div className="wrap">
        <div className={`${styles.panel} ${styles.election}`}>
          <div>
            <span className={`${styles.tag} ${styles.tagOk}`}>
              <span className={styles.dot} />
              {voting ? 'رأی‌گیری باز است' : 'ثبت‌نام نامزدها باز است'}
            </span>
            <h2 id="election">{e.titleFa}</h2>
            <p>
              {voting
                ? `${e.membersOnly ? 'اعضای تأییدشدهٔ شاخه' : 'همهٔ کاربرها'} می‌تونن به ${faDigits(e.maxChoices)} نامزد رأی بدن. رأی‌ها کاملاً مخفیه.`
                : `${faDigits(e.seats)} کرسی شورا خالیه؛ ${e.membersOnly ? 'اعضای شاخه' : 'همه'} می‌تونن نامزد بشن.`}
            </p>
            <div className={styles.cta}>
              <ButtonLink href={`/elections/${encodeURIComponent(e.slug)}`}>{voting ? 'همین حالا رأی بده' : 'ثبت‌نام نامزدی'}</ButtonLink>
              <ButtonLink href={`/elections/${encodeURIComponent(e.slug)}#candidates`} variant="secondary">
                آشنایی با نامزدها
              </ButtonLink>
            </div>
          </div>
          <div className={styles.electionTimer}>
            <span>{voting ? 'تا پایان رأی‌گیری' : 'تا پایان ثبت‌نام نامزدها'}</span>
            <Countdown to={to} seconds label={voting ? 'تا پایان رأی‌گیری' : 'تا پایان ثبت‌نام نامزدها'} />
          </div>
        </div>
      </div>
    </section>
  );
}

function News({ list }: { list: PostCard[] }) {
  const [top, ...rest] = list; // homeData puts the pinned (featured) post first
  const line = (p: PostCard) => [p.category?.nameFa, p.publishedAt && formatJalali(p.publishedAt)].filter(Boolean).join(' · ');
  return (
    <section className={styles.sec}>
      <div className="wrap">
        <Head title="توی شاخه چه خبره؟" href="/news" more="همهٔ خبرها" />
        <div className={styles.newsGrid}>
          <Link href={`/news/${encodeURIComponent(top.slug)}`} className={styles.newsTop}>
            <Cover src={top.coverUrl} label="عکس خبر" className={styles.newsCover} />
            <span className={styles.newsLine}>{line(top)}</span>
            <h3>{top.titleFa}</h3>
            {top.summaryFa && <p>{top.summaryFa}</p>}
          </Link>
          {rest.length > 0 && (
            <ul className={styles.newsList}>
              {rest.slice(0, 3).map((p) => (
                <li key={p.id}>
                  <Link href={`/news/${encodeURIComponent(p.slug)}`}>
                    <span className={styles.newsLine}>{line(p)}</span>
                    <strong>{p.titleFa}</strong>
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

function Publications({ magazine, podcast }: { magazine: Awaited<ReturnType<typeof homeData>>['magazine']; podcast: Awaited<ReturnType<typeof homeData>>['podcast'] }) {
  const title =
    magazine && podcast ? `${magazine.pub.nameFa} رو بخون، ${podcast.pub.nameFa} رو گوش بده` : magazine ? `نشریهٔ ${magazine.pub.nameFa}` : `پادکست ${podcast!.pub.nameFa}`;
  return (
    <section className={styles.sec}>
      <div className="wrap">
        <Head title={title} lead="نشریهٔ فصلی و پادکست شاخه؛ روایت دانشجوها از علم، صنعت و مسیر شغلی." href="/publications" more="آرشیو" />
        <div className={styles.pubGrid}>
          {magazine && (
            <article className={`${styles.panel} ${styles.mag}`}>
              <Link
                href={`/publications/${encodeURIComponent(magazine.pub.slug)}/${encodeURIComponent(magazine.issue.slug)}`}
                className={styles.magCover}
                aria-label={`شمارهٔ ${faDigits(magazine.issue.issueNumber)} ${magazine.pub.nameFa}`}
              >
                {magazine.issue.coverUrl ? (
                  <img src={magazine.issue.coverUrl} alt="" loading="lazy" />
                ) : (
                  <span className={styles.magArt} aria-hidden="true">
                    <small>نشریهٔ علمی شاخهٔ IEEE تبریز</small>
                    <b>{magazine.pub.nameFa}</b>
                    <span className="mono" dir="ltr">
                      No. {magazine.issue.issueNumber}
                      {magazine.issue.publishedAt && ` · ${isoToJalali(magazine.issue.publishedAt)?.y ?? ''}`}
                    </span>
                  </span>
                )}
              </Link>
              <div className={styles.pubText}>
                <span className={styles.tag}>
                  نشریهٔ {magazine.pub.nameFa} · شمارهٔ {faDigits(magazine.issue.issueNumber)}
                </span>
                <h3>{magazine.issue.titleFa}</h3>
                {magazine.issue.descriptionFa && <p>{magazine.issue.descriptionFa}</p>}
                <div className={styles.pubLinks}>
                  {magazine.issue.pdfUrl && (
                    <a href={downloadHref(magazine.issue.slug)} className={styles.more} target="_blank" rel="noopener">
                      دانلود PDF
                      <Icon name="download" size={16} />
                    </a>
                  )}
                  <Link href={`/publications/${encodeURIComponent(magazine.pub.slug)}`} className={styles.more}>
                    همهٔ شماره‌ها
                    <Icon name="arrowNext" size={16} />
                  </Link>
                </div>
              </div>
            </article>
          )}
          {podcast && (
            <article className={`${styles.panel} ${styles.pod}`}>
              <span className={styles.tag}>
                پادکست {podcast.pub.nameFa} · قسمت {faDigits(podcast.episode.episodeNumber)}
              </span>
              <h3>
                <Link href={`/publications/${encodeURIComponent(podcast.pub.slug)}/${encodeURIComponent(podcast.episode.slug)}`}>{podcast.episode.titleFa}</Link>
              </h3>
              {podcast.episode.guests && <p>مهمان: {podcast.episode.guests}</p>}
              {!podcast.episode.guests && podcast.episode.descriptionFa && <p>{podcast.episode.descriptionFa}</p>}
              <PodcastPlayer src={podcast.episode.audioUrl} duration={podcast.episode.durationSeconds} title={podcast.episode.titleFa} slug={podcast.episode.slug} />
              {podcast.episode.durationSeconds && <span className="sr-only">مدت: {duration(podcast.episode.durationSeconds)}</span>}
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
        <Head title="آدم‌های پشت شاخه" lead="شورای مرکزی و دبیرهای این دوره؛ هر سؤالی داری، مستقیم بهشون پیام بده." href="/about#council" more="همه" />
        <ul className={styles.team}>
          {list.slice(0, 5).map((m) => (
            <li key={m.id}>
              <Cover src={m.photoUrl} alt={m.fullNameFa} className={styles.teamPhoto} />
              <strong>{m.fullNameFa}</strong>
              <span>{m.positionFa}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Sponsors({ list }: { list: Awaited<ReturnType<typeof homeData>>['sponsors'] }) {
  return (
    <section className={`navy ${styles.sec}`} aria-labelledby="sponsor">
      <div className={`wrap ${styles.sponsorGrid}`}>
        <div>
          <h2 id="sponsor" className={styles.joinTitle}>
            برندتون رو به بهترین دانشجوهای برق معرفی کنید
          </h2>
          <p className={styles.lead}>معرفی برند در همایش‌ها و مسابقه‌های شاخه، جذب کارآموز و برگزاری کارگاه صنعتی مشترک با دانشجوهای برق و کامپیوتر.</p>
          <div className={styles.cta}>
            <ButtonLink href="/partnership" size="lg">
              دریافت پروپوزال همکاری
            </ButtonLink>
            <ButtonLink href="/partnership#packages" variant="secondary" size="lg">
              بسته‌های حمایتی
            </ButtonLink>
          </div>
        </div>
        {list.length > 0 && (
          <ul className={styles.logos} aria-label="حامیان شاخه">
            {list.slice(0, 6).map((sp) => (
              <li key={sp.id}>
                {sp.website ? (
                  <a href={sp.website} target="_blank" rel="noopener noreferrer sponsored" title={sp.nameFa}>
                    {sp.logoUrl ? <img src={sp.logoUrl} alt={sp.nameFa} loading="lazy" /> : sp.nameFa}
                  </a>
                ) : sp.logoUrl ? (
                  <img src={sp.logoUrl} alt={sp.nameFa} loading="lazy" />
                ) : (
                  <span>{sp.nameFa}</span>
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
          <h2 id="verify">گواهی دست رسیده؟</h2>
          <p>کدش رو وارد کن تا ببینی واقعاً از طرف شاخه صادر شده یا نه.</p>
        </div>
        <form action="/certificates" className={styles.verifyForm}>
          <label htmlFor="cert-code" className="sr-only">
            کد گواهی
          </label>
          <input id="cert-code" name="code" dir="ltr" className="mono" placeholder={`${prefix}000000`} required maxLength={40} autoComplete="off" spellCheck={false} />
          <button type="submit">استعلام</button>
        </form>
      </div>
    </section>
  );
}

function OrgJsonLd({ email, links }: { email: string; links: string[] }) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'شاخهٔ دانشجویی IEEE دانشگاه تبریز',
    alternateName: 'IEEE Student Branch, University of Tabriz',
    url: SITE_URL,
    logo: `${SITE_URL}/brand/logo.svg`,
    ...(email ? { email } : {}),
    ...(links.length ? { sameAs: links } : {}),
    parentOrganization: { '@type': 'Organization', name: 'IEEE', url: 'https://www.ieee.org' },
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
