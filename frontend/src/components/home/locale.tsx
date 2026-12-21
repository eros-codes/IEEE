/**
 * Everything that differs between the Persian home page (/) and the English one (/en): words, number and date formats,
 * which field of an item is read, and which items have text in the language at all. HomePage is written once against
 * this; a change to the page's layout or rules is made in one place for both languages.
 */
import type { homeData } from '@/lib/content';
import type { CourseCard, ElectionCard, EventCard, PostCard, TeamMember } from '@/lib/content-types';
import { toEn } from '@/lib/lang';
import { LEVEL_EN, en, enDate, enDay, enMonth, enToman, enYear, gregorianYear, hasPersian, isFreeAmount, priceLabelEn, seriesLineEn, typeLineEn, whenLineEn } from '@/lib/en';
import { LEVEL_LABEL, PHASE_LABEL, priceLabel, seriesLine, typeLine, whenLine, type Phase } from '@/lib/events';
import { dayNum, faDigits, formatJalali, isFree, isoToJalali, monthName, toman } from '@/lib/fa';
import type { IconName } from '@/components/ui/Icon';

export type Lang = 'fa' | 'en';
export type HomeData = Awaited<ReturnType<typeof homeData>>;
type Achievement = HomeData['achievements'][number];
type Magazine = NonNullable<HomeData['magazine']>;
type Podcast = NonNullable<HomeData['podcast']>;
type Sponsor = HomeData['sponsors'][number];

export interface HomeLocale {
  lang: Lang;
  /** between two facts on one line: «،» in Persian (a middle dot beside Persian digits reads as a zero «۰») */
  sep: string;
  /** the arrow that points "forward" in this direction of reading */
  forward: IconName;
  num: (n: number | string) => string;
  /** a link to a section of the site: its English page on /en when it has one (/events → /en/events), else as it is */
  to: (path: string) => string;
  /** which items have text in this language (the English page never mixes in Persian titles) */
  shows: {
    event: (e: EventCard) => boolean;
    course: (c: CourseCard) => boolean;
    news: (p: PostCard) => boolean;
    member: (m: TeamMember) => boolean;
    magazine: (m: Magazine) => boolean;
    podcast: (p: Podcast) => boolean;
    banner: (b: NonNullable<HomeData['banner']>) => boolean;
    achievement: (a: Achievement) => boolean;
  };
  hero: {
    /** the heading; `brand` is the class that colours «IEEE» */
    h1: (brand: string) => React.ReactNode;
    lead: (founded: string) => string;
    join: string;
    about: string;
    boardLabel: string;
    boardLabelNoMembers: string;
    awards: string;
    all: string;
    award: (a: Achievement) => { main: string; where: string | null; year: string | null };
  };
  events: {
    title: string;
    lead: string;
    titleNone: string;
    leadNone: string;
    all: string;
    calendar: string;
    photo: string;
    name: (e: EventCard) => string;
    /** place, or null when there is none in this language */
    where: (e: EventCard) => string | null;
    type: (e: EventCard) => string;
    price: (e: EventCard) => string;
    series: (e: EventCard) => string | null;
    when: (e: EventCard) => string;
    /** the tag above the title: phase or registration state */
    state: (e: EventCard, phase: Phase, held: boolean) => string;
    report: string;
    details: string;
    detailsRegister: string;
    liveResults: string;
    day: (iso: string) => string;
    month: (iso: string) => string;
    undated: [day: string, month: string];
    dateText: (iso: string) => string;
    free: (e: EventCard) => boolean;
  };
  membership: {
    title: React.ReactNode;
    lead: string;
    /** the first four that apply are shown; `vote` ones only while elections are shown on the site */
    perks: { icon: IconName; title: string; text: string; vote?: boolean }[];
    stepsTitle: string;
    steps: { t: string; d: string }[];
    apply: string;
    note: string;
  };
  courses: {
    title: string;
    lead: string;
    all: string;
    name: (c: CourseCard) => string;
    people: (c: CourseCard) => string[];
    facts: (c: CourseCard) => string;
    freeForMembers: string;
    free: string;
    money: (rials: string) => string;
    isFree: (rials: string | null) => boolean;
    note: string;
  };
  election: {
    tag: (voting: boolean) => string;
    name: (e: ElectionCard) => string;
    text: (e: ElectionCard, voting: boolean) => string;
    go: (voting: boolean) => string;
    candidates: string;
    until: (voting: boolean) => string;
  };
  news: {
    title: string;
    all: string;
    photo: string;
    name: (p: PostCard) => string;
    summary: (p: PostCard) => string | null;
    line: (p: PostCard) => string;
  };
  publications: {
    title: (m: Magazine | null, p: Podcast | null) => string;
    lead: string;
    archive: string;
    magName: (m: Magazine) => string;
    magLabel: (m: Magazine) => string;
    magArt: string;
    year: (iso: string) => string;
    magTag: (m: Magazine) => string;
    issueTitle: (m: Magazine) => string | null;
    issueText: (m: Magazine) => string | null;
    download: string;
    allIssues: string;
    podTag: (p: Podcast) => string;
    episodeTitle: (p: Podcast) => string;
    episodeText: (p: Podcast) => string | null;
  };
  team: { title: string; lead: string; all: string; photo: string; name: (m: TeamMember) => string; position: (m: TeamMember) => string };
  sponsors: { title: React.ReactNode; lead: string; deck: string; packages: string; label: string; name: (s: Sponsor) => string };
  verify: { title: string; text: string; label: string; button: string };
}

const FA: HomeLocale = {
  sep: '، ',
  lang: 'fa',
  forward: 'arrowNext',
  num: faDigits,
  to: (path) => path,
  shows: { event: () => true, course: () => true, news: () => true, member: () => true, magazine: () => true, podcast: () => true, banner: () => true, achievement: () => true },
  hero: {
    h1: (brand) => (
      <>
        انجمن علمی-دانشجویی و شاخهٔ دانشجویی <span className={brand}>IEEE</span>
        <br />
        دانشگاه تبریز
      </>
    ),
    lead: (founded) =>
      `${founded ? `از سال ${faDigits(founded)}، ` : ''}انجمن IEEE دانشگاه تبریز بستری است برای دانشجویان مهندسی برق و کامپیوتر تا کارگاه برگزار کنند، در رقابت‌های علمی شرکت کنند و نخستین پروژه‌هایشان را بسازند.`,
    join: 'درخواست عضویت',
    about: 'دربارهٔ انجمن',
    boardLabel: 'برد مدار انجمن؛ نمایشگرش رویداد بعدی و تعداد اعضا را نشان می‌دهد',
    boardLabelNoMembers: 'برد مدار انجمن؛ نمایشگرش رویداد بعدی را نشان می‌دهد',
    awards: 'افتخارات اخیر',
    all: 'همهٔ افتخارات',
    award: (a) => ({ main: a.rankLabelFa || a.titleFa, where: a.competitionName, year: a.achievedAt ? formatJalali(a.achievedAt).slice(0, 4) : null }),
  },
  events: {
    title: 'این ماه کجا می‌توانید باشید؟',
    lead: 'کارگاه‌ها، همایش‌ها و مسابقه‌هایی که ثبت‌نام آن‌ها باز است؛ بسیاری از آن‌ها برای اعضا رایگان است.',
    titleNone: 'اخیراً برگزار شد',
    leadNone: 'در حال حاضر رویداد پیش‌رویی برنامه‌ریزی نشده است؛ گزارش و تصاویر آخرین رویدادها را ببینید. رویدادهای بعدی از طریق کانال‌های انجمن اعلام می‌شود.',
    all: 'همهٔ رویدادها',
    calendar: 'تقویم کامل رویدادها',
    photo: 'عکس رویداد',
    name: (e) => e.titleFa,
    where: (e) => (e.isOnline ? 'آنلاین' : e.venueFa),
    type: (e) => typeLine(e),
    price: (e) => priceLabel(e),
    series: (e) => seriesLine(e),
    when: (e) => whenLine(e),
    state: (e, phase, held) =>
      held || phase === 'past'
        ? `${PHASE_LABEL.past}، `
        : phase === 'cancelled' || phase === 'ongoing'
          ? `${PHASE_LABEL[phase]}، `
          : e.registration.state === 'open'
            ? 'ثبت‌نام باز، '
            : e.registration.state === 'walk_in'
              ? 'ورود آزاد، '
              : '',
    report: 'گزارش و عکس‌ها',
    details: 'جزئیات',
    detailsRegister: 'جزئیات و ثبت‌نام',
    liveResults: 'نتایج زنده',
    day: dayNum,
    month: monthName,
    undated: ['؟', 'به‌زودی'],
    dateText: (iso) => formatJalali(iso),
    free: (e) => isFree(e.price),
  },
  membership: {
    title: 'عضو انجمن شوید؛ ثبت درخواست تنها دو دقیقه زمان می‌برد',
    lead: 'با عضویت در انجمن IEEE دانشگاه تبریز، کارت عضویت دریافت می‌کنید و در رویدادها و دوره‌ها از تخفیف ویژهٔ اعضا بهره‌مند می‌شوید.',
    perks: [
      { icon: 'ticketIn', title: 'تخفیف اعضا', text: 'تخفیف ویژهٔ اعضا در رویدادها و دوره‌ها، و امکان ثبت‌نام زودتر.' },
      { icon: 'users', title: 'حق رأی', text: 'شرکت در انتخابات شورای مرکزی و امکان نامزدی برای دبیری.', vote: true },
      { icon: 'card', title: 'کارت عضویت', text: 'کارت RFID اختصاصی اعضا؛ بخشی از حق عضویت نیز به امور خیریه اختصاص می‌یابد.' },
      { icon: 'shield', title: 'گواهی معتبر', text: 'گواهی‌های دارای کد استعلام که در رزومهٔ شما معتبر است.' },
    ],
    stepsTitle: 'سه قدم تا عضویت',
    steps: [
      { t: 'ثبت‌نام با شمارهٔ موبایل', d: 'کد تأیید برای شما پیامک می‌شود.' },
      { t: 'تکمیل پروفایل تحصیلی', d: 'دانشگاه، رشته و سال ورود؛ در دو دقیقه.' },
      { t: 'تأیید و فعال شدن عضویت', d: 'معمولاً تا ۴۸ ساعت؛ پس از آن، با پرداخت یک‌بارهٔ حق عضویت، عضویت شما فعال می‌شود.' },
    ],
    apply: 'درخواست عضویت',
    note: 'برای تمامی دانشجویان، حتی خارج از دانشگاه تبریز',
  },
  courses: {
    title: 'هر زمان که بخواهید، بیاموزید',
    lead: 'دوره‌های ویدیویی از مدرسان دانشگاه و صنعت.',
    all: 'همهٔ دوره‌ها',
    name: (c) => c.titleFa,
    people: (c) => c.instructors.map((i) => i.fullNameFa),
    facts: (c) => {
      const hours = c.seconds ? Math.max(1, Math.round(c.seconds / 3600)) : 0;
      return [c.level && LEVEL_LABEL[c.level], hours && `${faDigits(hours)} ساعت`, c.lessons && `${faDigits(c.lessons)} جلسه`].filter(Boolean).join('، ');
    },
    freeForMembers: 'رایگان برای اعضا',
    free: 'رایگان',
    money: (r) => toman(r),
    isFree: (r) => isFree(r),
    note: 'در پایان هر دوره، آزمون می‌دهید و گواهی دارای کد استعلام دریافت می‌کنید.',
  },
  election: {
    tag: (voting) => (voting ? 'رأی‌گیری باز است' : 'ثبت‌نام نامزدها باز است'),
    name: (e) => e.titleFa,
    text: (e, voting) =>
      voting
        ? `${e.membersOnly ? 'اعضای تأییدشدهٔ انجمن' : 'همهٔ کاربران'} می‌توانند به ${faDigits(e.maxChoices)} نامزد رأی دهند. رأی‌ها کاملاً محرمانه است.`
        : `${faDigits(e.seats)} کرسی شورا خالی است؛ ${e.membersOnly ? 'اعضای انجمن' : 'همهٔ کاربران'} می‌توانند نامزد شوند.`,
    go: (voting) => (voting ? 'همین حالا رأی دهید' : 'ثبت‌نام نامزدی'),
    candidates: 'آشنایی با نامزدها',
    until: (voting) => (voting ? 'تا پایان رأی‌گیری' : 'تا پایان ثبت‌نام نامزدها'),
  },
  news: {
    title: 'چه خبر از انجمن؟',
    all: 'همهٔ خبرها',
    photo: 'عکس خبر',
    name: (p) => p.titleFa,
    summary: (p) => p.summaryFa,
    line: (p) => [p.category?.nameFa, p.publishedAt && formatJalali(p.publishedAt)].filter(Boolean).join('، '),
  },
  publications: {
    title: (m, p) => (m && p ? `${m.pub.nameFa} را بخوانید، ${p.pub.nameFa} را بشنوید` : m ? `نشریهٔ ${m.pub.nameFa}` : `پادکست ${p!.pub.nameFa}`),
    lead: 'نشریهٔ فصلی و پادکست انجمن؛ روایت دانشجویان از علم، صنعت و مسیر شغلی.',
    archive: 'آرشیو',
    magName: (m) => m.pub.nameFa,
    magLabel: (m) => `شمارهٔ ${faDigits(m.issue.issueNumber)} ${m.pub.nameFa}`,
    magArt: 'نشریهٔ علمی IEEE دانشگاه تبریز',
    year: (iso) => String(isoToJalali(iso)?.y ?? ''),
    magTag: (m) => `نشریهٔ ${m.pub.nameFa}، شمارهٔ ${faDigits(m.issue.issueNumber)}`,
    issueTitle: (m) => m.issue.titleFa,
    issueText: (m) => m.issue.descriptionFa,
    download: 'دانلود PDF',
    allIssues: 'همهٔ شماره‌ها',
    podTag: (p) => `پادکست ${p.pub.nameFa}، قسمت ${faDigits(p.episode.episodeNumber)}`,
    episodeTitle: (p) => p.episode.titleFa,
    episodeText: (p) => (p.episode.guests ? `مهمان: ${p.episode.guests}` : p.episode.descriptionFa),
  },
  team: {
    title: 'اعضای شورای انجمن',
    lead: 'شورای مرکزی و دبیران این دوره؛ پرسش‌های خود را می‌توانید مستقیماً با ایشان در میان بگذارید.',
    all: 'همهٔ اعضای شورا',
    photo: 'عکس',
    name: (m) => m.fullNameFa,
    position: (m) => m.positionFa,
  },
  sponsors: {
    title: 'برند خود را به دانشجویان فعال مهندسی برق و کامپیوتر معرفی کنید',
    lead: 'معرفی برند در همایش‌ها و مسابقه‌های انجمن، جذب کارآموز و برگزاری کارگاه صنعتی مشترک با دانشجویان مهندسی برق و کامپیوتر.',
    deck: 'دریافت پروپوزال همکاری',
    packages: 'بسته‌های حمایتی',
    label: 'حامیان انجمن',
    name: (s) => s.nameFa,
  },
  verify: { title: 'استعلام گواهی', text: 'کد گواهی را وارد کنید تا از صدور آن توسط انجمن اطمینان یابید.', label: 'کد گواهی', button: 'استعلام' },
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const EN: HomeLocale = {
  sep: ' · ',
  lang: 'en',
  forward: 'arrowBack',
  num: (n) => String(n),
  to: (path) => (toEn(path.split('#')[0]) ? `/en${path === '/' ? '' : path}` : path),
  shows: {
    event: (e) => !!en(e.titleEn),
    course: (c) => !!en(c.titleEn),
    news: (p) => !!en(p.titleEn),
    member: (m) => !!en(m.fullNameEn) && !!en(m.positionEn),
    magazine: (m) => !!en(m.issue.titleEn),
    podcast: (p) => !!en(p.episode.titleEn),
    banner: (b) => !!en(b.titleEn),
    achievement: (a) => !!(en(a.rankLabelEn) || en(a.titleEn)),
  },
  hero: {
    h1: (brand) => (
      <>
        <span className={brand}>IEEE</span> Student Branch
        <br />
        University of Tabriz
      </>
    ),
    lead: (founded) => {
      const since = gregorianYear(founded);
      return `${since ? `Since ${since}, e` : 'E'}lectrical and computer engineering students in Tabriz have run workshops, entered competitions and built their first projects here.`;
    },
    join: 'Apply for membership',
    about: 'About the branch',
    boardLabel: "The branch's circuit board; its screens show the next event and the member count",
    boardLabelNoMembers: "The branch's circuit board; its screens show the next event",
    awards: 'Recent recognition',
    all: 'All recognition',
    award: (a) => {
      const rank = en(a.rankLabelEn);
      const main = rank ?? en(a.titleEn) ?? '';
      // a Persian competition name stays off the English page; the English title says where instead
      const where = a.competitionName && !hasPersian(a.competitionName) ? a.competitionName : rank ? en(a.titleEn) : null;
      return { main, where: where && where !== main ? where : null, year: a.achievedAt ? enYear(a.achievedAt) : null };
    },
  },
  events: {
    title: 'Where to be this month',
    lead: 'Workshops, conferences and competitions open for registration — many are free for members.',
    titleNone: 'Recently held',
    leadNone: 'Nothing coming up right now; here are the reports and photos from our latest events. New events are announced on our channels.',
    all: 'All events',
    calendar: 'Full event calendar',
    photo: 'Event photo',
    name: (e) => en(e.titleEn) ?? '',
    where: (e) => (e.isOnline ? 'Online' : en(e.venueEn)),
    type: (e) => typeLineEn(e),
    price: (e) => priceLabelEn(e),
    series: (e) => seriesLineEn(e),
    when: (e) => whenLineEn(e),
    state: (e, phase, held) =>
      held || phase === 'past'
        ? 'Held · '
        : phase === 'cancelled'
          ? 'Cancelled · '
          : phase === 'ongoing'
            ? 'Happening now · '
            : e.registration.state === 'open'
              ? 'Registration open · '
              : e.registration.state === 'walk_in'
                ? 'Free entry · '
                : '',
    report: 'Report & photos',
    details: 'Details',
    detailsRegister: 'Details & registration',
    liveResults: 'Live results',
    day: enDay,
    month: enMonth,
    undated: ['?', 'TBA'],
    dateText: enDate,
    free: (e) => isFreeAmount(e.price),
  },
  membership: {
    title: (
      <>
        Become a member
        <br />
        it takes two minutes to apply
      </>
    ),
    lead: 'Members get a membership card and discounts on events and courses.',
    perks: [
      { icon: 'ticketIn', title: 'Member discounts', text: 'On events and courses, plus early registration.' },
      { icon: 'users', title: 'A vote', text: 'In council elections, and the chance to run for a committee seat.', vote: true },
      { icon: 'card', title: 'Membership card', text: 'A personal RFID card; part of the fee goes to charity.' },
      { icon: 'shield', title: 'Verifiable certificates', text: 'Certificates with a verification code, ready for your CV.' },
    ],
    stepsTitle: 'Three steps to join',
    steps: [
      { t: 'Sign up with your phone number', d: 'We text you a verification code.' },
      { t: 'Complete your study profile', d: 'University, major and year of entry — two minutes.' },
      { t: 'Approval and activation', d: 'Usually within 48 hours; then a one-time membership fee activates it.' },
    ],
    apply: 'Apply for membership',
    note: 'Open to all students, including those outside the University of Tabriz',
  },
  courses: {
    title: 'Learn on your own schedule',
    lead: 'Video courses from university and industry instructors.',
    all: 'All courses',
    name: (c) => en(c.titleEn) ?? '',
    people: (c) => c.instructors.map((i) => en(i.fullNameEn)).filter((x): x is string => !!x),
    facts: (c) => {
      const hours = c.seconds ? Math.max(1, Math.round(c.seconds / 3600)) : 0;
      return [c.level && LEVEL_EN[c.level], hours && plural(hours, 'hr', 'hrs'), c.lessons && plural(c.lessons, 'lesson', 'lessons')].filter(Boolean).join(' · ');
    },
    freeForMembers: 'Free for members',
    free: 'Free',
    money: (r) => enToman(r),
    isFree: (r) => isFreeAmount(r),
    note: 'Every course ends with an exam and a certificate you can verify online. Course videos are in Persian unless marked otherwise.',
  },
  election: {
    tag: (voting) => (voting ? 'Voting is open' : 'Candidacy is open'),
    name: (e) => en(e.titleEn) ?? 'Central council election',
    text: (e, voting) =>
      voting
        ? `${e.membersOnly ? 'Approved members' : 'Everyone with an account'} can vote for up to ${plural(e.maxChoices, 'candidate', 'candidates')}. The ballot is fully secret.`
        : `${e.seats} council ${e.seats === 1 ? 'seat is' : 'seats are'} open; ${e.membersOnly ? 'members' : 'anyone'} can stand as a candidate.`,
    go: (voting) => (voting ? 'Vote now' : 'Stand as a candidate'),
    candidates: 'Meet the candidates',
    until: (voting) => (voting ? 'Until voting closes' : 'Until candidacy closes'),
  },
  news: {
    title: "What's happening",
    all: 'All news',
    photo: 'News photo',
    name: (p) => en(p.titleEn) ?? '',
    summary: (p) => en(p.summaryEn),
    line: (p) => [en(p.category?.nameEn), p.publishedAt && enDate(p.publishedAt)].filter(Boolean).join(' · '),
  },
  publications: {
    title: (m, p) => {
      const mag = m && EN.publications.magName(m);
      const pod = p && (en(p.pub.nameEn) ?? 'our podcast');
      return mag && pod ? `Read ${mag}, listen to ${pod}` : mag ? `Read ${mag}` : `Listen to ${pod}`;
    },
    lead: "The branch's quarterly magazine and podcast — students on science, industry and careers (in Persian).",
    archive: 'Archive',
    magName: (m) => en(m.pub.nameEn) ?? 'our magazine',
    magLabel: (m) => `${EN.publications.magName(m)} issue ${m.issue.issueNumber}`,
    magArt: 'IEEE Tabriz science magazine',
    year: enYear,
    magTag: (m) => `${EN.publications.magName(m)} · Issue ${m.issue.issueNumber}`,
    issueTitle: (m) => en(m.issue.titleEn),
    issueText: (m) => en(m.issue.descriptionEn),
    download: 'Download PDF',
    allIssues: 'All issues',
    podTag: (p) => `${en(p.pub.nameEn) ?? 'our podcast'} podcast · Episode ${p.episode.episodeNumber}`,
    episodeTitle: (p) => en(p.episode.titleEn) ?? '',
    episodeText: (p) => en(p.episode.descriptionEn),
  },
  team: {
    title: 'The people behind the branch',
    lead: "This year's council — message them directly with any question.",
    all: 'All council members',
    photo: 'Photo',
    name: (m) => en(m.fullNameEn) ?? '',
    position: (m) => en(m.positionEn) ?? '',
  },
  sponsors: {
    title: (
      <>
        Put your brand in front
        <br />
        of active EE and CE students
      </>
    ),
    lead: 'Brand presence at our conferences and competitions, intern hiring and joint industry workshops with electrical and computer engineering students.',
    deck: 'Get the sponsorship deck',
    packages: 'Sponsorship packages',
    label: 'Our sponsors',
    name: (s) => en(s.nameEn) ?? s.nameFa,
  },
  verify: { title: 'Got a certificate?', text: 'Enter its code to check that the branch really issued it.', label: 'Certificate code', button: 'Verify' },
};

export const HOME_LOCALES: Record<Lang, HomeLocale> = { fa: FA, en: EN };
