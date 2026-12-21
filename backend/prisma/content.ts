/**
 * Real site content that ships with the repo: events, news posts with their photo albums, achievements, the council
 * (team members with photos), the Telegram and Instagram links, courses announced before their videos are in
 * (content-courses.ts) and the first frequently asked questions of the about, courses and events pages (content-faqs.ts).
 *
 *   npm run db:content -w backend
 *
 * Safe to run again: an event, post, album, achievement or course that already exists (same slug / same title and date) is skipped,
 * so content edited later in the admin panel is never overwritten. Pictures go through ImagesService exactly like
 * an admin upload (EXIF dropped, WebP, original/medium/thumb), into whatever storage the .env points at (local or S3).
 * Needs a super admin (npm run db:seed with SEED_SUPER_ADMIN_PHONE): posts are published under that account.
 */
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pgAdapter } from '../src/prisma/adapter';
import { type Prisma, PrismaClient } from '../src/generated/prisma/client';
import { validateEnv } from '../src/config/env';
import type { AppConfig } from '../src/config/app-config';
import { StorageService } from '../src/storage/storage.service';
import { ImagesService } from '../src/storage/images.service';
import { readingMinutes, sanitizeBody } from '../src/common/utils/html';
import { signRevalidate } from '../src/frontend/revalidate.service';
import { seriesOpenFor } from '../src/events/series';
import { COURSES, type CourseItem, POSTS, TALKS } from './content-courses';
import { FAQS, FAQS_EARLIER, FAQS_FORMAL_1 } from './content-faqs';
import { ALBUM_TITLE_EN, CAPTIONS_EN, COURSE_EN, EVENT_DESCRIPTION_EN, POST_BODY_EN, SESSION_TITLES_EN, SPEAKER_EN, TAG_EN } from './content-en';

const env = validateEnv(process.env);
const prisma = new PrismaClient({ adapter: pgAdapter(env.DATABASE_URL) });
const cfg = { get: (k: keyof typeof env) => env[k], isProd: env.NODE_ENV === 'production' } as unknown as AppConfig;
const images = new ImagesService(new StorageService(cfg));

const MEDIA = join(__dirname, 'media');
/** something was added: the site's cached pages are refreshed at the end */
let changed = false;
const photo = (file: string) => readFile(join(MEDIA, file));
/** Tehran wall-clock time → Date (Iran has no DST since 1402). */
const tehran = (isoLocal: string) => new Date(`${isoLocal}+03:30`);

interface Album {
  slug: string;
  /** the event (by slug) the album belongs to; its page then shows the album */
  event?: string;
  titleFa: string;
  /** English, for /en/gallery (the album is listed there only with it) */
  titleEn?: string;
  takenAt: string; // yyyy-mm-dd
  /** the photo (by file) that becomes the album cover */
  cover: string;
  photos: { file: string; captionFa: string }[];
}

interface Achievement {
  titleFa: string;
  /** English, for the /en landing (shown only when filled in) */
  titleEn?: string;
  rankLabelEn?: string;
  descriptionEn?: string;
  descriptionFa: string;
  competitionName: string;
  rankLabelFa: string;
  people: string;
  achievedAt: string; // yyyy-mm-dd
  image: string;
  isFeatured: boolean;
}

export interface NewsItem {
  /** default news; blog = an article (#دانستنی_های_مهندسی) */
  postType?: 'news' | 'blog';
  slug: string;
  titleFa: string;
  summaryFa: string;
  /** English, for the /en landing; its links lead to the Persian page */
  titleEn?: string;
  summaryEn?: string;
  /** HTML; run through the same sanitizer as the admin editor */
  bodyFa: string;
  cover: string;
  publishedAt: string; // Tehran local time
  /** a date an earlier version of this file loaded by mistake: corrected if the post still has it */
  wrongPublishedAt?: string;
  isFeatured: boolean;
  tags: [slug: string, nameFa: string][];
  /** the event (by slug) this post reports on; the event page lists it */
  relatedEvent?: string;
  album?: Album;
  achievement?: Achievement;
}

/** An instructor or speaker, matched by Persian name; what's missing on an existing one is filled in. */
export interface SpeakerItem {
  fullNameFa: string;
  fullNameEn?: string;
  headlineFa: string;
  bioFa?: string;
  photo?: string;
}

export interface EventItem {
  slug: string;
  eventType: 'workshop' | 'class' | 'conference' | 'competition' | 'webinar' | 'visit' | 'other';
  titleFa: string;
  titleEn?: string;
  summaryFa: string;
  summaryEn?: string;
  /** HTML; run through the same sanitizer as the admin editor */
  descriptionFa: string;
  /** the same in English, for /en/events */
  descriptionEn?: string;
  venueFa: string;
  venueEn?: string;
  /** what an earlier version of this file loaded by mistake: corrected where the event still has it, never an edit made in the panel */
  wrong?: { venueFa?: string; venueEn?: string };
  cover: string;
  /** false = open entry: no registration box, anyone can come */
  registrationRequired: boolean;
  /** a series: how many parts it will have; the later ones get their sessions from the admin panel once dated */
  plannedSessions?: number;
  sessions: { titleFa: string; startsAt: string; endsAt: string }[]; // Tehran local time
  speakers: (SpeakerItem & { session: number })[]; // session = index in sessions
}

// ─── content ────────────────────────────────────────────────────────────────────────────────────────────────

const EVENTS: EventItem[] = [
  {
    slug: 'yol',
    eventType: 'conference',
    titleFa: 'سلسله‌نشست‌های یول | مسیری برای آینده',
    titleEn: 'YOL: A Path to the Future',
    summaryEn:
      'A talk series in five parts: in each, a successful figure from industry talks about the road after university, from working in industry to filing patents, investment and the job market. Entry is free and open to everyone.',
    venueEn: 'Khodapanah Hall, Faculty of Electrical and Computer Engineering, University of Tabriz',
    summaryFa:
      'سلسله‌نشست‌هایی در پنج قسمت که در هر قسمت، یک چهرهٔ موفق صنعت از مسیر حرفه‌ای پس از دانشگاه می‌گوید؛ از کار در صنعت تا ثبت اختراع، سرمایه‌گذاری و ورود به بازار کار. ورود برای همه آزاد و رایگان است.',
    descriptionFa: `
<p>«یول» در زبان ترکی به معنای «راه» است. این سلسله‌نشست‌ها را شاخهٔ دانشجویی IEEE دانشگاه تبریز با همکاری انجمن علمی مهندسی کامپیوتر برگزار می‌کند تا دانشجویان، پیش از پایان تحصیل، با مسیرهای پیش رو آشنا شوند.</p>
<p>در هر قسمت، یکی از چهره‌های موفق صنعت و کارآفرینی از تجربهٔ خود می‌گوید: کار در پروژه‌های صنعتی، ثبت اختراع، سرمایه‌گذاری و ورود به بازار کار. این مجموعه در پنج قسمت برگزار می‌شود.</p>
<h2>شرکت در نشست‌ها</h2>
<p>شرکت در نشست‌ها برای همهٔ علاقه‌مندان آزاد و رایگان است و نیازی به ثبت‌نام ندارد. نشست‌ها در تالار خداپناه دانشکدهٔ مهندسی برق و کامپیوتر برگزار می‌شوند.</p>
<p>با توجه به مجازی شدن کلاس‌های دانشگاه، زمان نشست‌های بعدی متعاقباً از طریق همین صفحه و کانال‌های شاخه اعلام خواهد شد.</p>`,
    descriptionEn: `
<p>“Yol” means “road” in Turkish. The IEEE Student Branch at the University of Tabriz runs this talk series with the Computer Engineering Scientific Association, so that students learn about the roads ahead before they graduate.</p>
<p>In each part, a successful figure from industry and entrepreneurship shares their experience: working on industrial projects, filing patents, investment and entering the job market. The series has five parts.</p>
<h2>Attending</h2>
<p>The talks are free and open to everyone, with no registration. They are held in Khodapanah Hall at the Faculty of Electrical and Computer Engineering.</p>
<p>As university classes have moved online, the dates of the next talks will be announced on this page and on the branch’s channels.</p>`,
    venueFa: 'تالار خداپناه، دانشکدهٔ مهندسی برق و کامپیوتر دانشگاه تبریز',
    cover: 'yol-1405/event-cover.jpg',
    registrationRequired: false,
    plannedSessions: 5,
    sessions: [{ titleFa: 'قسمت اول: نقش مهندسان برق در پروژه‌های صنعتی', startsAt: '2026-12-05T12:00:00', endsAt: '2026-12-05T13:30:00' }],
    speakers: [{ fullNameFa: 'مهندس پورامیری', headlineFa: 'مدیرعامل شرکت صنعتی ایما', photo: 'yol-1405/speaker.jpg', session: 0 }],
  },
  {
    slug: 'ieee-day-2025',
    eventType: 'other',
    titleFa: 'جشن روز جهانی IEEE، مهر ۱۴۰۴',
    titleEn: 'IEEE Day 2025',
    summaryEn:
      'IEEE Day, celebrated together by the IEEE student branches of the University of Tabriz and Sahand University of Technology on the 141st anniversary of the first gathering of IEEE members, under the global theme “Leveraging Technology for a Better Tomorrow”.',
    venueEn: 'Khodapanah Hall, Faculty of Electrical and Computer Engineering, University of Tabriz',
    summaryFa:
      'جشن روز جهانی IEEE با همکاری شاخه‌های دانشجویی IEEE دانشگاه تبریز و دانشگاه صنعتی سهند، در صد و چهل و یکمین سالگرد نخستین گردهمایی اعضای IEEE و با شعار جهانی «بهره‌گیری از فناوری برای فردایی بهتر».',
    descriptionFa: `
<p>روز IEEE هر سال در نخستین سه‌شنبهٔ ماه اکتبر، به یاد نخستین گردهمایی اعضای IEEE برای تبادل ایده‌های فنی در سال ۱۸۸۴، در سراسر جهان گرامی داشته می‌شود. شاخهٔ دانشجویی IEEE دانشگاه تبریز جشن سال ۲۰۲۵ این روز را با همکاری شاخهٔ دانشجویی IEEE دانشگاه صنعتی سهند و با شعار جهانی «بهره‌گیری از فناوری برای فردایی بهتر» (<span dir="ltr" lang="en">Leveraging Technology for a Better Tomorrow</span>) برگزار کرد.</p>
<p>برنامهٔ جشن شامل سخنرانی معرفی IEEE، برش کیک صد و چهل و یکمین سالگرد و پذیرایی بود.</p>`,
    descriptionEn: `
<p>IEEE Day is celebrated around the world every year on the first Tuesday of October, in memory of the first gathering of IEEE members to share technical ideas in 1884. The IEEE Student Branch at the University of Tabriz held the 2025 celebration together with the IEEE Student Branch at Sahand University of Technology, under the global theme “Leveraging Technology for a Better Tomorrow”.</p>
<p>The programme included a talk introducing IEEE, a cake for the 141st anniversary, and refreshments.</p>`,
    venueFa: 'تالار خداپناه، دانشکدهٔ مهندسی برق و کامپیوتر دانشگاه تبریز',
    cover: 'ieee-day-1404/event-cover.jpg',
    registrationRequired: true,
    // the day is known (Thursday 17 Mehr 1404); the hours are not, so the panel should correct them if someone has them
    sessions: [{ titleFa: 'جشن روز جهانی IEEE', startsAt: '2025-10-09T10:00:00', endsAt: '2025-10-09T12:00:00' }],
    speakers: [],
  },
  {
    slug: 'jabehdar-maralani-tribute',
    eventType: 'other',
    titleFa: 'آیین بزرگداشت استادِ استادان، استاد دکتر پرویز جبه‌دار مارالانی',
    titleEn: 'A Tribute to Professor Parviz Jabehdar Maralani',
    summaryFa:
      'آیین بزرگداشت مقام علمی و اخلاقی استاد دکتر پرویز جبه‌دار مارالانی، چهرهٔ ماندگار و پیشکسوت مهندسی برق ایران، به پاس بیش از نیم‌قرن تلاش در عرصهٔ دانش، آموزش، پژوهش و پرورش نسل‌های مهندسی ایران؛ همراه با سخنرانی ویژهٔ دکتر جواد صالحی با عنوان «به سوی آیندهٔ اینترنت کوانتومی».',
    summaryEn:
      'A ceremony honouring Professor Parviz Jabehdar Maralani, a distinguished figure of electrical engineering in Iran, for more than half a century of teaching, research and training generations of Iranian engineers; opened by a special talk by Professor Jawad A. Salehi, “Towards Future Quantum Internet”.',
    descriptionFa: `
<p>دانشکدهٔ مهندسی برق و کامپیوتر دانشگاه تبریز با همکاری انجمن‌های علمی-دانشجویی، از جمله IEEE دانشگاه تبریز و انجمن علمی مهندسی پزشکی، آیین بزرگداشت مقام علمی و اخلاقی استاد دکتر پرویز جبه‌دار مارالانی را برگزار کرد. استاد جبه‌دار، استاد تمام دانشکدهٔ مهندسی برق و کامپیوتر دانشگاه تهران، مترجم کتاب‌های «نظریهٔ اساسی مدارها و شبکه‌ها»، «الکترومغناطیس میدان و موج» و «سیگنال‌ها و سیستم‌ها» است.</p>
<h2>برنامه</h2>
<p><strong>سخنرانی ویژه (سالن گارنت):</strong> «به سوی آیندهٔ اینترنت کوانتومی»، دکتر جواد صالحی، استاد تمام دانشکدهٔ مهندسی برق دانشگاه صنعتی شریف. این سخنرانی به پاسداشت کارنامهٔ استاد جبه‌دار تقدیم شد.</p>
<p><strong>آیین بزرگداشت (سالن کهربا):</strong> سخنرانی دکتر علی رستمی (رئیس دانشکدهٔ مهندسی برق و کامپیوتر)، دکتر محمدتقی اعلمی (رئیس دانشگاه تبریز)، دکتر ابراهیم اصل سلیمانی، دکتر جواد صالحی، دکتر سید حسین حسینی، دکتر مسعود شفیعی و دکتر فروهر فرزانه، نمایش فیلم‌هایی از مفاخر آذربایجان و ویدئویی دربارهٔ استاد، سخنان استاد جبه‌دار و آیین تجلیل از ایشان.</p>`,
    descriptionEn: `
<p>The Faculty of Electrical and Computer Engineering at the University of Tabriz, with student scientific associations including IEEE University of Tabriz and the Biomedical Engineering Scientific Association, held a ceremony honouring the scholarly and moral standing of Professor Parviz Jabehdar Maralani. Professor Jabehdar, a full professor at the School of Electrical and Computer Engineering of the University of Tehran, translated the Persian editions of textbooks on the basic theory of circuits and networks, electromagnetic fields and waves, and signals and systems.</p>
<h2>Programme</h2>
<p><strong>Special talk (Garnet hall):</strong> “Towards Future Quantum Internet” by Professor Jawad A. Salehi, full professor of electrical engineering at Sharif University of Technology, dedicated to Professor Jabehdar’s legacy.</p>
<p><strong>Ceremony (Kahroba hall):</strong> talks by the dean of the Faculty of Electrical and Computer Engineering, the president of the University of Tabriz and colleagues of the professor; films about notable figures of Azerbaijan and a video about the professor; Professor Jabehdar’s own words; and the honouring ceremony.</p>`,
    venueFa: 'سالن‌های کهربا و گارنت، دانشکدهٔ مهندسی برق و کامپیوتر دانشگاه تبریز',
    venueEn: 'Kahroba and Garnet halls, Faculty of Electrical and Computer Engineering, University of Tabriz',
    cover: 'jabehdar-1405/event-cover.jpg',
    registrationRequired: false,
    sessions: [
      { titleFa: 'سخنرانی ویژه: به سوی آیندهٔ اینترنت کوانتومی (سالن گارنت)', startsAt: '2026-12-16T09:30:00', endsAt: '2026-12-16T10:30:00' },
      { titleFa: 'آیین بزرگداشت استاد جبه‌دار (سالن کهربا)', startsAt: '2026-12-16T11:00:00', endsAt: '2026-12-16T13:45:00' },
    ],
    // a speaker is listed once per event: Dr. Salehi under his talk (he also spoke at the ceremony)
    speakers: [
      {
        fullNameFa: 'دکتر جواد صالحی',
        fullNameEn: 'Jawad A. Salehi',
        headlineFa: 'استاد تمام دانشکدهٔ مهندسی برق دانشگاه صنعتی شریف',
        bioFa:
          'عضو کادر فنی گروه تحقیقات کاربردی آزمایشگاه‌های بل، پژوهشگر تمام‌وقت مرکز علوم مخابرات دانشگاه کالیفرنیای جنوبی و پژوهشگر مهمان آزمایشگاه اطلاعات و سامانه‌های تصمیم‌گیری دانشگاه MIT.',
        photo: 'jabehdar-1405/speakers/salehi.jpg',
        session: 0,
      },
      {
        fullNameFa: 'دکتر علی رستمی',
        headlineFa: 'رئیس دانشکدهٔ مهندسی برق و کامپیوتر دانشگاه تبریز',
        bioFa: 'استاد تمام گروه مهندسی الکترونیک دانشکدهٔ مهندسی برق و کامپیوتر دانشگاه تبریز.',
        photo: 'jabehdar-1405/speakers/rostami.jpg',
        session: 1,
      },
      {
        fullNameFa: 'دکتر محمدتقی اعلمی',
        headlineFa: 'رئیس دانشگاه تبریز',
        bioFa: 'استاد گروه مهندسی عمران (آب) دانشگاه تبریز.',
        photo: 'jabehdar-1405/speakers/alami.jpg',
        session: 1,
      },
      {
        fullNameFa: 'دکتر ابراهیم اصل سلیمانی',
        headlineFa: 'استاد تمام دانشکدهٔ مهندسی برق و کامپیوتر دانشگاه تهران',
        photo: 'jabehdar-1405/speakers/asl-soleymani.jpg',
        session: 1,
      },
      {
        fullNameFa: 'دکتر سید حسین حسینی',
        headlineFa: 'استاد تمام گروه مهندسی قدرت دانشکدهٔ مهندسی برق و کامپیوتر دانشگاه تبریز',
        photo: 'jabehdar-1405/speakers/hosseini.jpg',
        session: 1,
      },
      {
        fullNameFa: 'دکتر مسعود شفیعی',
        headlineFa: 'استاد تمام دانشکدهٔ مهندسی برق دانشگاه صنعتی امیرکبیر',
        photo: 'jabehdar-1405/speakers/shafiei.jpg',
        session: 1,
      },
      {
        fullNameFa: 'دکتر فروهر فرزانه',
        headlineFa: 'استاد تمام دانشکدهٔ مهندسی برق دانشگاه صنعتی شریف',
        photo: 'jabehdar-1405/speakers/farzaneh.jpg',
        session: 1,
      },
      {
        fullNameFa: 'دکتر پرویز جبه‌دار مارالانی',
        fullNameEn: 'Parviz Jabehdar Maralani',
        headlineFa: 'استاد تمام دانشکدهٔ مهندسی برق و کامپیوتر دانشگاه تهران',
        bioFa: 'عضو کادر فنی آزمایشگاه‌های بل؛ مترجم کتاب‌های «نظریهٔ اساسی مدارها و شبکه‌ها»، «الکترومغناطیس میدان و موج» و «سیگنال‌ها و سیستم‌ها».',
        photo: 'jabehdar-1405/speakers/jabehdar.jpg',
        session: 1,
      },
    ],
  },
];

const SHAB_ELM_ALBUM = 'shab-elm-tabriz-1405';
const HAREKAT_ALBUM = 'harekat-19-tabriz-1405';
const JABEHDAR_ALBUM = 'jabehdar-maralani-tribute-1405';

const NEWS: NewsItem[] = [
  {
    slug: 'ieee-day-2025-tabriz-sahand',
    titleFa: 'جشن روز جهانی IEEE با همکاری شاخه‌های دانشجویی دانشگاه تبریز و دانشگاه صنعتی سهند برگزار شد',
    titleEn: 'IEEE Day 2025 celebrated by the student branches of the University of Tabriz and Sahand University of Technology',
    summaryEn:
      'The IEEE student branches of the University of Tabriz and Sahand University of Technology celebrated IEEE Day on Thursday, 9 October 2025, in Khodapanah Hall of the Faculty of Electrical and Computer Engineering, University of Tabriz. The programme included a talk introducing IEEE, cutting the cake for its 141st anniversary, and refreshments.',
    summaryFa:
      'جشن روز جهانی IEEE، پنج‌شنبه ۱۷ مهر ۱۴۰۴، به همت شاخه‌های دانشجویی IEEE دانشگاه تبریز و دانشگاه صنعتی سهند در تالار خداپناه دانشکدهٔ مهندسی برق و کامپیوتر دانشگاه تبریز برگزار شد. سخنرانی معرفی IEEE، برش کیک صد و چهل و یکمین سالگرد و پذیرایی، برنامه‌های این جشن بود.',
    bodyFa: `
<p>جشن روز جهانی IEEE (IEEE Day)، پنج‌شنبه ۱۷ مهر ۱۴۰۴، به همت شاخهٔ دانشجویی IEEE دانشگاه تبریز و با همکاری شاخهٔ دانشجویی IEEE دانشگاه صنعتی سهند، در تالار خداپناه دانشکدهٔ مهندسی برق و کامپیوتر دانشگاه تبریز برگزار شد و با استقبال دانشجویان دو دانشگاه همراه بود.</p>
<p>روز IEEE هر سال در نخستین سه‌شنبهٔ ماه اکتبر، به یاد نخستین گردهمایی اعضای IEEE برای تبادل ایده‌های فنی در سال ۱۸۸۴، در سراسر جهان گرامی داشته می‌شود و شاخه‌ها و بخش‌های IEEE در کشورهای مختلف، در روزهای پیرامون آن برنامه‌های خود را برگزار می‌کنند. شعار جهانی این روز «بهره‌گیری از فناوری برای فردایی بهتر» (<span dir="ltr" lang="en">Leveraging Technology for a Better Tomorrow</span>) است.</p>
<h2>برنامه‌های جشن</h2>
<ul>
<li><strong>معرفی IEEE:</strong> برنامه با سخنرانی‌ای در معرفی IEEE و فعالیت‌های آن آغاز شد.</li>
<li><strong>برش کیک صد و چهل و یکمین سالگرد:</strong> به مناسبت صد و چهل و یکمین سالگرد نخستین گردهمایی اعضای IEEE، کیک جشن در جمع حاضران بریده شد.</li>
<li><strong>پذیرایی و گفت‌وگو:</strong> پذیرایی، فرصتی برای آشنایی و گفت‌وگوی دانشجویان و اعضای دو شاخه فراهم کرد.</li>
<li><strong>عکس یادگاری:</strong> عکس جمعی حاضران با نوشتهٔ «<span dir="ltr" lang="en">HAPPY IEEE DAY 2025</span>» از لحظه‌های ماندگار این جشن بود.</li>
</ul>
<p>تصاویر این جشن را در <a href="/gallery/ieee-day-2025">آلبوم جشن روز جهانی IEEE، مهر ۱۴۰۴</a> ببینید.</p>`,
    cover: 'ieee-day-1404/cover.jpg',
    publishedAt: '2025-10-09T18:00:00',
    isFeatured: false,
    tags: [['ieee-day', 'روز IEEE']],
    relatedEvent: 'ieee-day-2025',
    album: {
      slug: 'ieee-day-2025',
      event: 'ieee-day-2025',
      titleFa: 'جشن روز جهانی IEEE، مهر ۱۴۰۴',
      titleEn: 'IEEE Day 2025',
      takenAt: '2025-10-09',
      cover: 'ieee-day-1404/05-group.jpg',
      photos: [
        { file: 'ieee-day-1404/01-talk.jpg', captionFa: 'سخنرانی معرفی IEEE در آغاز جشن' },
        { file: 'ieee-day-1404/02-guests.jpg', captionFa: 'حاضران در جشن روز جهانی IEEE' },
        { file: 'ieee-day-1404/03-hall.jpg', captionFa: 'تالار خداپناه در جشن روز جهانی IEEE' },
        { file: 'ieee-day-1404/04-cake.jpg', captionFa: 'برش کیک صد و چهل و یکمین سالگرد IEEE' },
        { file: 'ieee-day-1404/05-group.jpg', captionFa: 'عکس یادگاری حاضران در پایان جشن' },
      ],
    },
  },
  {
    slug: 'yol-episode-1-1405',
    titleFa: 'نخستین نشست از سلسله‌نشست‌های «یول» برگزار شد',
    titleEn: 'First session of the YOL talk series held',
    summaryEn:
      'The first session of “YOL: A Path to the Future” was held on 5 December 2026 in Khodapanah Hall of the Faculty of Electrical and Computer Engineering, with Mr. Pouramiri, CEO of IMA Industrial Company, and more than 60 students. The talk was about the role of electrical engineers in industrial projects.',
    summaryFa:
      'نخستین نشست از سلسله‌نشست‌های «یول | مسیری برای آینده» با حضور مهندس پورامیری، مدیرعامل شرکت صنعتی ایما، و بیش از ۶۰ نفر از دانشجویان در تالار خداپناه دانشکدهٔ مهندسی برق و کامپیوتر برگزار شد. موضوع این نشست، نقش مهندسان برق در پروژه‌های صنعتی بود.',
    bodyFa: `
<p>نخستین نشست از سلسله‌نشست‌های «یول | مسیری برای آینده»، شنبه ۱۴ آذر ۱۴۰۵ با حضور جناب مهندس پورامیری، مدیرعامل شرکت صنعتی ایما، در تالار خداپناه دانشکدهٔ مهندسی برق و کامپیوتر دانشگاه تبریز برگزار شد. این نشست به همت شاخهٔ دانشجویی IEEE دانشگاه تبریز و با همکاری انجمن علمی مهندسی کامپیوتر، با حضور بیش از ۶۰ نفر از دانشجویان برگزار شد.</p>
<p>«یول» در زبان ترکی به معنای «راه» است؛ مجموعه‌ای پنج‌قسمتی که در هر قسمت، یکی از چهره‌های موفق صنعت و کارآفرینی از مسیر حرفه‌ای پس از دانشگاه، از کار در صنعت تا ثبت اختراع، سرمایه‌گذاری و ورود به بازار کار، سخن می‌گوید.</p>
<h2>محورهای نشست</h2>
<p>مهندس پورامیری در این نشست از نقش و جایگاه مهندسان برق در پروژه‌های صنعتی و کارخانه‌ها گفت و به این محورها پرداخت:</p>
<ul>
<li><strong>وظایف مهندسان در کارخانه:</strong> از کار مهندس قدرت در محاسبهٔ مصارف خط تولید، روشنایی و واحدهای یوتیلیتی و تعیین ظرفیت ژنراتور، تا کار مهندس کنترل در تهیهٔ اسناد فرایند و استخراج حلقه‌ها و توالی‌های کنترلی.</li>
<li><strong>تجهیزات و سامانه‌های کنترلی صنعت:</strong> معرفی ابزار دقیق، کنترل‌کننده‌های منطقی برنامه‌پذیر (PLC) و سامانه‌های کنترل و پایش فرایند که در پروژه‌های صنعتی به کار می‌روند.</li>
<li><strong>افزونگی در سامانه‌های صنعتی:</strong> پیش‌بینی رایانه‌ها و سامانه‌های پشتیبان که در صورت از کار افتادن سامانهٔ اصلی، بی‌درنگ و بدون وقفه در کار سیستم وارد مدار شوند.</li>
<li><strong>آمادگی پیش از شروع پروژه:</strong> ضرورت فراهم بودن و آزمایش تمام تجهیزات پیش از آغاز کار. او با اشاره به تجربهٔ یکی از پروژه‌های خود در اطراف کرمانشاه توضیح داد که نبودِ آمادگی کامل و آزمایش‌نشدن تجهیزات از پیش، می‌تواند کاری دوروزه را به دو تا سه هفته بکشاند.</li>
</ul>
<p>با توجه به مجازی شدن کلاس‌های دانشگاه، زمان نشست‌های بعدی یول متعاقباً از طریق <a href="/events/yol">صفحهٔ رویداد یول</a> و کانال‌های شاخه اعلام خواهد شد.</p>
<p>تصاویر این نشست را در <a href="/gallery/yol-episode-1">آلبوم نشست اول یول</a> ببینید.</p>`,
    cover: 'yol-1405/cover.jpg',
    publishedAt: '2026-12-12T10:00:00',
    isFeatured: false,
    tags: [
      ['yol', 'یول'],
      ['career', 'مسیر شغلی'],
    ],
    relatedEvent: 'yol',
    album: {
      slug: 'yol-episode-1',
      event: 'yol',
      titleFa: 'یول | نشست اول',
      titleEn: 'YOL: first session',
      takenAt: '2026-12-05',
      cover: 'yol-1405/03-hall.jpg',
      photos: [
        { file: 'yol-1405/01-guest-poster.jpg', captionFa: 'مهندس پورامیری، مدیرعامل شرکت صنعتی ایما، مهمان نخستین نشست یول' },
        { file: 'yol-1405/02-guest.jpg', captionFa: 'آغاز نشست «یول | مسیری برای آینده»' },
        { file: 'yol-1405/03-hall.jpg', captionFa: 'تالار خداپناه در نخستین نشست یول' },
        { file: 'yol-1405/04-power.jpg', captionFa: 'وظایف مهندس قدرت: محاسبهٔ مصارف کارخانه' },
        { file: 'yol-1405/05-control.jpg', captionFa: 'مهندسی کنترل: از اسناد فرایند تا حلقه‌های کنترلی' },
        { file: 'yol-1405/06-ieee-slide.jpg', captionFa: 'گفت‌وگو با دانشجویان' },
        { file: 'yol-1405/07-audience.jpg', captionFa: 'حاضران در نشست' },
        { file: 'yol-1405/08-ieee-intro.jpg', captionFa: 'معرفی شاخهٔ دانشجویی IEEE دانشگاه تبریز' },
        { file: 'yol-1405/09-hosts.jpg', captionFa: 'برگزارکنندگان نشست در کنار مهمان' },
        { file: 'yol-1405/10-group.jpg', captionFa: 'عکس یادگاری حاضران با مهمان نشست' },
      ],
    },
  },
  {
    slug: 'harekat-19-tabriz-1405',
    titleFa: 'حضور شاخهٔ دانشجویی IEEE دانشگاه تبریز در بخش درون‌دانشگاهی نوزدهمین جشنوارهٔ حرکت',
    titleEn: 'The IEEE Student Branch at the university round of the 19th Harekat Festival',
    summaryEn:
      'From 6 to 10 December 2026, the IEEE Student Branch of the University of Tabriz, together with the Computer Engineering Scientific Association, presented its members’ work in robotics, power grid protection, telecommunications and software at the booth of the Faculty of Electrical and Computer Engineering in the university round of the 19th Harekat Festival.',
    summaryFa:
      'شاخهٔ دانشجویی IEEE دانشگاه تبریز همراه با انجمن علمی مهندسی کامپیوتر، از ۱۵ تا ۱۹ آذر ۱۴۰۵ در غرفهٔ دانشکدهٔ مهندسی برق و کامپیوتر در بخش درون‌دانشگاهی نوزدهمین جشنوارهٔ حرکت حضور داشت و دستاوردهای اعضای خود را در حوزه‌های رباتیک، حفاظت از شبکهٔ برق، مخابرات و نرم‌افزار ارائه کرد.',
    bodyFa: `
<p>بخش درون‌دانشگاهی نوزدهمین جشنوارهٔ حرکت، جشنوارهٔ ویژهٔ دستاوردهای انجمن‌های علمی-دانشجویی، از ۱۵ تا ۱۹ آذر ۱۴۰۵ در ساختمان امور دانشجویان دانشگاه تبریز برگزار شد. در این دوره، غرفه‌ها بر اساس دانشکده سازمان‌دهی شده بودند و شاخهٔ دانشجویی IEEE دانشگاه تبریز همراه با انجمن علمی مهندسی کامپیوتر (CEA) در غرفهٔ مشترک دانشکدهٔ مهندسی برق و کامپیوتر حضور داشت.</p>
<p>استاندار آذربایجان‌شرقی نیز سه‌شنبه ۱۷ آذر در جریان بازدید از جشنواره، از غرفه‌های انجمن‌های علمی بازدید کرد و با دانشجویان دربارهٔ طرح‌ها و دستاوردهایشان گفت‌وگو کرد.</p>
<h2>پروژه‌های شاخهٔ دانشجویی IEEE</h2>
<p><strong>ربات تعاملی آیوی:</strong> ربات رومیزی احساسی که با حسگرهای لمسی، ژیروسکوپ، حسگر نور، دوربین و میکروفون دیجیتال با کاربران تعامل می‌کند. آیوی با فاصلهٔ زیاد پربازدیدترین پروژهٔ غرفه بود.</p>
<p><strong>دو اختراع ثبت‌شده:</strong></p>
<ul>
<li>حسگری که در صورت تماس با جسم رسانا، اعم از فلز یا حتی انگشت دست، جریان را در کمتر از یک میکروثانیه قطع می‌کند.</li>
<li>«سنسور آنالیزور فرکانس و سیگنال‌های لرزشی و صوتی مبتنی بر یادگیری عمیق»؛ حسگری که با پایش دائمی لرزش‌ها و صداهای منتقل‌شده از طریق کابل‌ها، سرقت، خرابکاری و تخلیهٔ جزئی در دکل‌های برق را تشخیص می‌دهد و به‌صورت برخط هشدار ارسال می‌کند.</li>
</ul>
<p><strong>سامانهٔ فووا:</strong> سامانهٔ مرکزی که داده‌های این حسگرها را دریافت و پایش می‌کند، وضعیت را به کاربران نمایش می‌دهد و در شرایط غیرعادی هشدار صادر می‌کند. فووا پس از آیوی بیشترین استقبال را از سوی بازدیدکنندگان داشت.</p>
<p><strong>ربات‌های فوتبالیست:</strong> تیمی از ربات‌های فوتبالیست مجهز به ۱۶ حسگر مادون قرمز و سامانهٔ حرکتی چندچرخ که شش ربات آن در زمین با یکدیگر بازی می‌کنند.</p>
<p><strong>آنتن ارتباطی:</strong> آنتنی برای انتقال پایدار داده تا فاصلهٔ ۴۰۰ کیلومتر.</p>
<p><strong>وب‌سایت آوِل:</strong> سامانهٔ مدیریت کافه و رستوران با منو، رزرو میز، ثبت نظر، بازی و الگوریتم پیشنهاد سفارش که در آزمون روی ۴۰۰ سناریوی مختلف، ۹۸ درصد پیشنهادهای درست ارائه کرده است.</p>
<h2>پروژه‌های انجمن علمی مهندسی کامپیوتر</h2>
<p>انجمن علمی مهندسی کامپیوتر نیز در همین غرفه دو بازی تعاملی مبتنی بر وب‌کم ارائه کرد: یک بازی پرتابی که با حرکت دست جلوی دوربین کنترل می‌شود و یک بازی برش میوه که با حرکت دادن یک شمشیر فیزیکی جلوی دوربین انجام می‌شود. هر دو بازی با استقبال بازدیدکنندگان همراه بودند. این انجمن همچنین نرم‌افزاری برای برآورد هزینهٔ ساخت ساختمان بر اساس نقشه و مشخصات پروژه ارائه کرد.</p>
<p>در کنار پروژه‌ها، نشریهٔ علمی شاخهٔ دانشجویی IEEE، «تک‌پالس»، نیز به بازدیدکنندگان معرفی شد.</p>
<p>نتایج داوری بخش درون‌دانشگاهی جشنواره پس از جمع‌بندی اعلام خواهد شد. شاخهٔ دانشجویی IEEE دانشگاه تبریز از همهٔ اعضایی که در آماده‌سازی و اجرای این غرفه مشارکت داشتند، قدردانی می‌کند.</p>
<p>تصاویر بیشتر را در <a href="/gallery/${HAREKAT_ALBUM}">آلبوم جشنوارهٔ حرکت</a> ببینید.</p>`,
    cover: 'harekat-1405/cover.jpg',
    publishedAt: '2026-12-12T11:00:00',
    isFeatured: false,
    tags: [
      ['harekat', 'جشنواره حرکت'],
      ['ivy', 'آیوی'],
      ['fova', 'فووا'],
    ],
    album: {
      slug: HAREKAT_ALBUM,
      titleFa: 'بخش درون‌دانشگاهی نوزدهمین جشنوارهٔ حرکت',
      titleEn: 'The 19th Harekat Festival, university round',
      takenAt: '2026-12-06',
      cover: 'harekat-1405/2-booth.jpg',
      photos: [
        { file: 'harekat-1405/1-hall.jpg', captionFa: 'سالن نمایشگاه بخش درون‌دانشگاهی نوزدهمین جشنوارهٔ حرکت' },
        { file: 'harekat-1405/2-booth.jpg', captionFa: 'غرفهٔ انجمن‌های علمی دانشکدهٔ مهندسی برق و کامپیوتر' },
        { file: 'harekat-1405/3-above.jpg', captionFa: 'استقبال بازدیدکنندگان از غرفهٔ دانشکده' },
        { file: 'harekat-1405/4-ivy.jpg', captionFa: 'ربات تعاملی آیوی در کنار دستگاه فووا' },
        { file: 'harekat-1405/5-game.jpg', captionFa: 'بازی تعاملی مبتنی بر وب‌کم انجمن علمی مهندسی کامپیوتر' },
      ],
    },
  },
  {
    slug: 'shab-elm-tabriz-1405-best-booth',
    titleFa: 'غرفهٔ دانشکدهٔ مهندسی برق و کامپیوتر، غرفهٔ برتر رویداد شب علم دانشگاه تبریز شد',
    titleEn: 'Electrical and Computer Engineering booth named best booth of the University of Tabriz Science Night',
    summaryEn:
      'At the University of Tabriz Science Night on Thursday, 10 December 2026, the booth of the Faculty of Electrical and Computer Engineering, run with the IEEE Student Branch and the Computer Engineering Scientific Association, was named the best booth of the event. The work shown included the interactive robot Ivy, the Medi-band health monitoring system and the FOVA power cable monitoring system.',
    summaryFa:
      'در رویداد شب علم دانشگاه تبریز که پنجشنبه ۱۹ آذر ۱۴۰۵ برگزار شد، غرفهٔ دانشکدهٔ مهندسی برق و کامپیوتر با مشارکت شاخهٔ دانشجویی IEEE و انجمن علمی مهندسی کامپیوتر به‌عنوان غرفهٔ برتر رویداد انتخاب شد. ربات تعاملی آیوی، سامانهٔ پایش سلامت مدی‌بند و سامانهٔ پایش کابل‌های برق فووا از جمله دستاوردهای ارائه‌شده در این غرفه بودند.',
    bodyFa: `
<p>رویداد «شب علم» پنجشنبه ۱۹ آذر ۱۴۰۵ با حمایت بنیاد ملی علم ایران در دانشگاه تبریز برگزار شد. این رویداد که نخستین شب علم منطقهٔ شمال‌غرب کشور بود، با شعار «۸ قرن پیشگامی در علم، یک شب با هم» و با هدف عمومی‌سازی علم و معرفی دستاوردهای پژوهشی دانشگاه به شهروندان، به‌ویژه کودکان و نوجوانان، برپا شد. نمایشگاه غرفه‌های دانشکده‌ها، انجمن‌های علمی و مجموعه‌های صنعتی از ساعت ۱۶ تا ۲۰ دایر بود و آیین اختتامیه پس از آن در تالار وحدت دانشگاه برگزار شد.</p>
<p>شاخهٔ دانشجویی IEEE دانشگاه تبریز در این رویداد مجموعه‌ای از پروژه‌های اعضای خود را در حوزه‌های رباتیک، سلامت هوشمند، پایش صنعتی و نرم‌افزار به نمایش گذاشت.</p>
<h2>پروژه‌های ارائه‌شده</h2>
<p><strong>ربات تعاملی آیوی:</strong> ربات رومیزی تعاملی که دانشجویان کارشناسی مهندسی کامپیوتر برای سرگرمی کودکان طراحی و ساخته‌اند. آیوی با بهره‌گیری از حسگرهای لمسی، ژیروسکوپ، حسگر نور، دوربین و میکروفون دیجیتال، محرک‌های محیطی را دریافت و پردازش می‌کند و با رفتارهای احساسی مانند واکنش به نوازش و قلقلک، خوابیدن، عصبانی‌شدن، تعامل صوتی و نقاشی‌کشیدن با کاربران ارتباط برقرار می‌کند. این ربات با استقبال گستردهٔ کودکان و خانواده‌ها روبه‌رو شد.</p>
<p><strong>سامانهٔ مدی‌بند:</strong> سامانه‌ای تحت وب و دوزبانه برای پایش از راه دور وضعیت بیماران. دستبند هوشمند این سامانه علائم حیاتی از جمله ضربان قلب، فشار خون، میزان اکسیژن خون و دمای بدن را اندازه‌گیری و به‌صورت برخط برای پزشک ارسال می‌کند.</p>
<p><strong>سامانهٔ فووا:</strong> سامانهٔ مرکزی پایش کابل‌های برق که داده‌های حسگرهای میدانی را دریافت، تحلیل و نمایش می‌دهد و در صورت بروز شرایط غیرعادی هشدار صادر می‌کند. این سامانه بر پایهٔ اختراعات ثبت‌شدهٔ اعضای شاخه در حوزهٔ حفاظت از تجهیزات شبکهٔ برق توسعه یافته است.</p>
<p><strong>وب‌سایت آوِل:</strong> سامانهٔ مدیریت کافه و رستوران شامل منو، رزرو میز، ثبت نظر و بازی، با الگوریتم پیشنهاد سفارش که با پرسیدن سه تا پنج سؤال دربارهٔ حال‌وهوا و سلیقهٔ مشتری، سه پیشنهاد متناسب ارائه می‌دهد. این الگوریتم در آزمون روی ۴۰۰ سناریوی مختلف، ۹۸ درصد پیشنهادهای درست ارائه کرده است.</p>
<p><strong>بازطراحی وب‌سایت کیمیا پایش:</strong> طراحی تازهٔ رابط کاربری و ساختار وب‌سایت این مجموعه.</p>
<h2>انتخاب به‌عنوان غرفهٔ برتر</h2>
<p>در پایان رویداد، غرفهٔ دانشکدهٔ مهندسی برق و کامپیوتر (انجمن علمی مهندسی کامپیوتر و شاخهٔ دانشجویی IEEE) به‌عنوان غرفهٔ برتر رویداد شب علم دانشگاه تبریز معرفی شد. این عنوان حاصل تلاش جمعی از دانشجویان دانشکده است که با وجود محدودیت زمانی و چالش‌های اجرایی، دستاوردهای علمی خود را به زبانی ساده و ملموس با عموم مردم به اشتراک گذاشتند.</p>
<p>شاخهٔ دانشجویی IEEE دانشگاه تبریز از همهٔ اعضا و همراهانی که در آماده‌سازی و اجرای این غرفه مشارکت داشتند، و همچنین از دبیرخانهٔ شب علم دانشگاه تبریز صمیمانه قدردانی می‌کند.</p>
<p>تصاویر بیشتر این رویداد را در <a href="/gallery/${SHAB_ELM_ALBUM}">آلبوم شب علم</a> ببینید.</p>`,
    cover: 'shab-elm-1405/cover.jpg',
    publishedAt: '2026-12-12T12:00:00',
    isFeatured: true,
    tags: [
      ['shab-elm', 'شب علم'],
      ['ivy', 'آیوی'],
      ['fova', 'فووا'],
    ],
    album: {
      slug: SHAB_ELM_ALBUM,
      titleFa: 'شب علم دانشگاه تبریز ۱۴۰۵',
      titleEn: 'University of Tabriz Science Night 2026',
      takenAt: '2026-12-10',
      cover: 'shab-elm-1405/1-booth.jpg',
      photos: [
        { file: 'shab-elm-1405/1-booth.jpg', captionFa: 'غرفهٔ شاخهٔ دانشجویی IEEE در نمایشگاه شب علم' },
        { file: 'shab-elm-1405/2-present.jpg', captionFa: 'معرفی پروژه‌ها به بازدیدکنندگان' },
        { file: 'shab-elm-1405/3-crowd.jpg', captionFa: 'استقبال بازدیدکنندگان از نمایشگاه شب علم' },
        { file: 'shab-elm-1405/4-team.jpg', captionFa: 'تیم غرفه در شب علم دانشگاه تبریز' },
      ],
    },
    achievement: {
      titleFa: 'غرفهٔ برتر رویداد شب علم دانشگاه تبریز',
      titleEn: 'University of Tabriz Science Night',
      rankLabelEn: 'Best booth',
      descriptionEn:
        'The booth of the Faculty of Electrical and Computer Engineering, run with the IEEE Student Branch and the Computer Engineering Scientific Association, was named the best booth at the closing ceremony of the University of Tabriz Science Night.',
      descriptionFa:
        'غرفهٔ دانشکدهٔ مهندسی برق و کامپیوتر با مشارکت شاخهٔ دانشجویی IEEE و انجمن علمی مهندسی کامپیوتر، در آیین اختتامیهٔ رویداد شب علم دانشگاه تبریز به‌عنوان غرفهٔ برتر معرفی شد.',
      competitionName: 'شب علم دانشگاه تبریز',
      rankLabelFa: 'غرفهٔ برتر',
      people: 'شاخهٔ دانشجویی IEEE و انجمن علمی مهندسی کامپیوتر',
      achievedAt: '2026-12-10',
      image: 'shab-elm-1405/4-team.jpg',
      isFeatured: true,
    },
  },
  {
    slug: 'jabehdar-maralani-tribute-1405',
    titleFa: 'آیین بزرگداشت «استادِ استادان»، استاد پرویز جبه‌دار مارالانی در دانشگاه تبریز برگزار شد',
    titleEn: 'University of Tabriz honours Professor Parviz Jabehdar Maralani',
    summaryFa:
      'آیین بزرگداشت مقام علمی و اخلاقی استاد دکتر پرویز جبه‌دار مارالانی، چهرهٔ ماندگار و پیشکسوت مهندسی برق ایران، چهارشنبه ۲۵ آذر ۱۴۰۵ در دانشکدهٔ مهندسی برق و کامپیوتر دانشگاه تبریز برگزار شد؛ مراسمی که سالن ۲۸۰ نفری کهربا را بسیار فراتر از ظرفیتش پر کرد.',
    summaryEn:
      'On Wednesday, 16 December 2026, the Faculty of Electrical and Computer Engineering of the University of Tabriz held a ceremony honouring Professor Parviz Jabehdar Maralani, with talks by fellow professors and a special lecture by Professor Jawad A. Salehi on the future quantum internet. The 280-seat hall overflowed, and the ceremony was streamed live to a second hall.',
    bodyFa: `
<p>آیین بزرگداشت مقام علمی و اخلاقی استاد دکتر پرویز جبه‌دار مارالانی، چهرهٔ ماندگار و پیشکسوت مهندسی برق ایران، چهارشنبه ۲۵ آذر ۱۴۰۵ به همت دانشکدهٔ مهندسی برق و کامپیوتر دانشگاه تبریز و با همکاری انجمن‌های علمی-دانشجویی، از جمله IEEE دانشگاه تبریز و انجمن علمی مهندسی پزشکی، برگزار شد. این آیین به پاس بیش از نیم‌قرن تلاش استاد در عرصهٔ دانش، آموزش، پژوهش و پرورش نسل‌های مهندسی ایران برپا شد.</p>
<p>دکتر جبه‌دار، استاد تمام دانشکدهٔ مهندسی برق و کامپیوتر دانشگاه تهران و عضو کادر فنی آزمایشگاه‌های بل، مترجم کتاب‌های «نظریهٔ اساسی مدارها و شبکه‌ها»، «الکترومغناطیس میدان و موج» و «سیگنال‌ها و سیستم‌ها» است؛ کتاب‌هایی که نسل‌ها مهندس برق ایران با آن‌ها درس خوانده‌اند.</p>
<h2>سخنرانی علمی: به سوی آیندهٔ اینترنت کوانتومی</h2>
<p>برنامه از ساعت ۹:۳۰ با سخنرانی ویژهٔ دکتر جواد صالحی، استاد تمام دانشکدهٔ مهندسی برق دانشگاه صنعتی شریف، در سالن گارنت آغاز شد. ایشان سخنرانی‌شان را به پاسداشت کارنامهٔ درخشان استاد جبه‌دار تقدیم کردند و از اینترنت کوانتومی گفتند: نسل تازه‌ای از شبکه‌های ارتباطی که به‌جای بیت با کیوبیت کار می‌کند و با تکیه بر اصول مکانیک کوانتومی، به‌ویژه درهم‌تنیدگی، اطلاعات را به شیوه‌ای کاملاً متفاوت جابه‌جا می‌کند.</p>
<p>مهم‌ترین دستاورد این فناوری، ارتباطی است که ذاتاً امن است: هر تلاشی برای شنود، خودِ حالت کوانتومی را به هم می‌زند و آشکار می‌شود؛ ویژگی‌ای که آن را برای تبادل اطلاعات حساس بسیار ارزشمند می‌کند. به گفتهٔ دکتر صالحی، اینترنت کوانتومی در آینده بستر ارتباط میان کامپیوترهای کوانتومی خواهد بود و می‌تواند دنیای محاسبات و فناوری اطلاعات را دگرگون کند.</p>
<h2>آیین بزرگداشت</h2>
<p>بخش اصلی مراسم از ساعت ۱۱ در سالن کهربا برگزار شد. دکتر علی رستمی، رئیس دانشکدهٔ مهندسی برق و کامپیوتر، و دکتر محمدتقی اعلمی، رئیس دانشگاه تبریز، سخنرانان آغاز مراسم بودند. پس از آن دکتر ابراهیم اصل سلیمانی (دانشگاه تهران)، دکتر جواد صالحی و دکتر فروهر فرزانه (دانشگاه صنعتی شریف)، دکتر سید حسین حسینی (دانشگاه تبریز) و دکتر مسعود شفیعی (دانشگاه صنعتی امیرکبیر) از جایگاه علمی و منش اخلاقی استاد سخن گفتند. در فاصلهٔ سخنرانی‌ها فیلم‌هایی از مفاخر آذربایجان، از جمله حسن رشدیه، قطران تبریزی، شهریار، پروین اعتصامی و جبار باغچه‌بان، پخش شد.</p>
<p>پس از نمایش ویدئویی دربارهٔ زندگی و کارنامهٔ استاد، دکتر جبه‌دار خود پشت تریبون رفتند و برای حاضران سخن گفتند.</p>
<h2>از زبان استاد</h2>
<p>استاد جبه‌دار در سخنانشان از سال‌های بازگشت به ایران گفتند. در دوران تحصیل در آمریکا، برنامهٔ آموزشی مهندسی برق آن‌جا را با برنامهٔ ایران مقایسه کرده و درس‌ها و کتاب‌هایی را برگزیده بودند که آوردنشان به ایران به پیشرفت آموزش مهندسی برق کمک کند. پس از بازگشت، درس‌های تازه‌ای را معرفی کردند و برای هر درس کتابی مشخص پیشنهاد دادند. چون دانشجویان می‌خواستند این کتاب‌ها را به فارسی بخوانند و فرصتی برای تألیف نبود، خودشان دست به ترجمه زدند؛ به گفتهٔ خودشان، از همین رو شمار کتاب‌های ترجمه‌شدهٔ ایشان از کتاب‌های تألیفی‌شان بیشتر است.</p>
<p>ایشان از شیوهٔ تدریس استادان دانشگاه کالیفرنیا، برکلی هم یاد کردند: استادان نکته‌های مهم درس را روی تخته می‌نوشتند و در میانهٔ کلاس، ناگهان از دانشجویی سؤالی می‌پرسیدند که پاسخش در همان نوشته‌ها بود؛ به این ترتیب دانشجو ناچار بود تمام مدت حواسش به درس باشد. استاد این شیوه را بسیار پسندیدند و در کلاس‌های خودشان به کار گرفتند.</p>
<p>به گفتهٔ استاد، سالی که به ایران بازگشتند کامپیوتر هنوز در کشور جا نیفتاده بود. ایشان با درس «آشنایی با کامپیوتر و برنامه‌نویسی» شروع کردند و بی‌درنگ، همراه سه جوان دیگر که آن‌ها هم تازه از آمریکا بازگشته بودند، نوشتن کتابی دربارهٔ برنامه‌نویسی کامپیوتر را آغاز کردند. این کتاب در سال ۱۳۵۲ منتشر شد و نخستین کتاب برنامه‌نویسی کامپیوتر در ایران بود. کتاب با استقبال دانشجویان روبه‌رو شد و پرتیراژترین کتاب دانشگاه تهران شد.</p>
<p>مراسم با تجلیل از استاد و عکس یادگاری سخنرانان و استادان به پایان رسید و استاد در پایان، کتاب‌هایشان را برای دانشجویان امضا کردند.</p>
<h2>فراتر از ظرفیت</h2>
<p>سالن ۲۸۰ نفری کهربا بسیار فراتر از ظرفیتش پر شد و شمار زیادی از استادان، پیشکسوتان، دانشجویان و میهمانان تا پایان مراسم سرپا ایستادند. بیش از نیمی از سالن ۸۰ نفری گارنت نیز برای تماشای پخش زندهٔ مراسم پر شد و جمعی هم به دلیل نبود جا ناچار به بازگشت شدند.</p>
<p>تصاویر بیشتر را در <a href="/gallery/${JABEHDAR_ALBUM}">آلبوم آیین بزرگداشت استاد جبه‌دار</a> ببینید.</p>`,
    cover: 'jabehdar-1405/cover.jpg',
    publishedAt: '2026-12-18T09:00:00',
    isFeatured: true,
    tags: [
      ['jabehdar', 'استاد جبه‌دار'],
      ['quantum-internet', 'اینترنت کوانتومی'],
    ],
    relatedEvent: 'jabehdar-maralani-tribute',
    album: {
      slug: JABEHDAR_ALBUM,
      event: 'jabehdar-maralani-tribute',
      titleFa: 'آیین بزرگداشت استاد پرویز جبه‌دار مارالانی',
      titleEn: 'Tribute to Professor Parviz Jabehdar Maralani',
      takenAt: '2026-12-16',
      cover: 'jabehdar-1405/06-kahroba.jpg',
      photos: [
        { file: 'jabehdar-1405/22-poster.jpg', captionFa: 'پوستر آیین بزرگداشت استادِ استادان، استاد دکتر پرویز جبه‌دار مارالانی' },
        { file: 'jabehdar-1405/23-poster-salehi.jpg', captionFa: 'پوستر سخنرانی ویژهٔ دکتر جواد صالحی: به سوی آیندهٔ اینترنت کوانتومی' },
        { file: 'jabehdar-1405/01-arrival.jpg', captionFa: 'استقبال از میهمانان در بدو ورود به دانشکده' },
        { file: 'jabehdar-1405/02-salehi-slide.jpg', captionFa: 'سخنرانی دکتر جواد صالحی در سالن گارنت' },
        { file: 'jabehdar-1405/03-salehi.jpg', captionFa: 'دکتر جواد صالحی، استاد دانشگاه صنعتی شریف' },
        { file: 'jabehdar-1405/04-garnet.jpg', captionFa: 'حاضران در سخنرانی اینترنت کوانتومی' },
        { file: 'jabehdar-1405/05-garnet-back.jpg', captionFa: 'سالن گارنت در سخنرانی «به سوی آیندهٔ اینترنت کوانتومی»' },
        { file: 'jabehdar-1405/06-kahroba.jpg', captionFa: 'سالن کهربا، بسیار فراتر از ظرفیت' },
        { file: 'jabehdar-1405/07-kahroba-side.jpg', captionFa: 'استادان، دانشجویان و میهمانان در سالن کهربا' },
        { file: 'jabehdar-1405/08-front-rows.jpg', captionFa: 'ردیف‌های نخست سالن کهربا' },
        { file: 'jabehdar-1405/09-rostami.jpg', captionFa: 'سخنرانی دکتر علی رستمی، رئیس دانشکدهٔ مهندسی برق و کامپیوتر' },
        { file: 'jabehdar-1405/10-alami.jpg', captionFa: 'سخنرانی دکتر محمدتقی اعلمی، رئیس دانشگاه تبریز' },
        { file: 'jabehdar-1405/11-speech.jpg', captionFa: 'مجری برنامه در آیین بزرگداشت' },
        { file: 'jabehdar-1405/12-asl-soleymani.jpg', captionFa: 'سخنرانی دکتر ابراهیم اصل سلیمانی، استاد دانشگاه تهران' },
        { file: 'jabehdar-1405/13-salehi-ceremony.jpg', captionFa: 'سخنرانی دکتر جواد صالحی در آیین بزرگداشت' },
        { file: 'jabehdar-1405/14-guests.jpg', captionFa: 'استادان و میهمانان آیین بزرگداشت' },
        { file: 'jabehdar-1405/15-guests-close.jpg', captionFa: 'میهمانان در سالن کهربا' },
        { file: 'jabehdar-1405/16-jabehdar.jpg', captionFa: 'سخنان استاد پرویز جبه‌دار مارالانی' },
        { file: 'jabehdar-1405/17-applause.jpg', captionFa: 'تشویق حاضران' },
        { file: 'jabehdar-1405/18-stage.jpg', captionFa: 'عکس یادگاری سخنرانان و استادان پس از آیین تجلیل' },
        { file: 'jabehdar-1405/19-signing.jpg', captionFa: 'امضای کتاب‌های استاد جبه‌دار برای دانشجویان' },
        { file: 'jabehdar-1405/20-interview.jpg', captionFa: 'گفت‌وگوی خبرگزاری صدا و سیما در حاشیهٔ مراسم' },
        { file: 'jabehdar-1405/21-group.jpg', captionFa: 'عکس یادگاری استادان، کادر دانشکده و تیم برگزاری' },
      ],
    },
  },
];

// ─── team and site links ───────────────────────────────────────────────────────

/** The council shown on the home page and /about, in this order (photos: media/team, square). */
const TEAM: { fullNameFa: string; fullNameEn: string; positionFa: string; positionEn: string; photo: string }[] = [
  { fullNameFa: 'سینا فخری', fullNameEn: 'Sina Fakhri', positionFa: 'نایب‌رئیس شاخه', positionEn: 'Vice Chair', photo: 'team/sina-fakhri.jpg' },
  { fullNameFa: 'علی مرسلی', fullNameEn: 'Ali Morsali', positionFa: 'دبیر انجمن و رئیس شاخه', positionEn: 'Branch Chair', photo: 'team/ali-morsali.jpg' },
  { fullNameFa: 'آروین ثقفی', fullNameEn: 'Arvin Saghafi', positionFa: 'مسئول تیم نرم‌افزار', positionEn: 'Software Team Lead', photo: 'team/arvin-saghafi.jpg' },
  {
    fullNameFa: 'تایماز مهدی‌زاده',
    fullNameEn: 'Taymaz Mahdizadeh',
    positionFa: 'مدیر مسئول نشریه',
    positionEn: 'Managing Director, Magazine',
    photo: 'team/taymaz-mahdizadeh.jpg',
  },
  {
    fullNameFa: 'رضا علی‌اکبری',
    fullNameEn: 'Reza Aliakbari',
    positionFa: 'سردبیر و ویراستار نشریه',
    positionEn: 'Editor-in-Chief, Magazine',
    photo: 'team/reza-aliakbari.jpg',
  },
];

/** Site settings the footer and the contact page read. Set only when empty: an admin's later edit stays. */
const SETTINGS: [string, string][] = [
  ['site.instagram', 'https://instagram.com/tbz__ieee'],
  ['site.telegram', 'https://t.me/tabriz_ieee'],
  ['site.linkedin', 'https://linkedin.com/company/ieee-university-of-tabriz'],
  ['site.youtube', 'https://www.youtube.com/@IEEE_TBZ_UNI'],
];

// ─── loader ─────────────────────────────────────────────────────────────────────────────────────────────────

async function author() {
  const r = await prisma.userRole.findFirst({ where: { role: { roleKey: 'super_admin' } }, orderBy: { id: 'asc' }, select: { userId: true } });
  if (!r) throw new Error('No super admin yet: run `npm run db:seed -w backend` with SEED_SUPER_ADMIN_PHONE set, then run this again.');
  return r.userId;
}

async function newsCategory(postType: 'news' | 'blog' = 'news') {
  for (const slug of postType === 'news' ? ['event-news', 'news'] : ['engineering', 'articles']) {
    const c = await prisma.postCategory.findFirst({ where: { slug, postType }, select: { id: true } });
    if (c) return c.id;
  }
  if (postType === 'blog') return (await prisma.postCategory.findFirst({ where: { postType }, orderBy: { id: 'asc' }, select: { id: true } }))?.id ?? null;
  return null; // no category yet: pick one later in the panel
}

/** The speaker with this Persian name, created if new; an existing one only gets what it lacks (photo, English name…). */
async function speaker(sp: SpeakerItem, authorId: bigint) {
  const found = await prisma.speaker.findFirst({ where: { fullNameFa: sp.fullNameFa } });
  if (found) {
    const data: Prisma.SpeakerUpdateInput = missing(found, { fullNameEn: sp.fullNameEn, headlineFa: sp.headlineFa, bioFa: sp.bioFa });
    if (sp.photo && !found.photoUrl) data.photoUrl = (await images.single(await photo(sp.photo))).url;
    if (Object.keys(data).length) await prisma.speaker.update({ where: { id: found.id }, data });
    return found.id;
  }
  const photoUrl = sp.photo ? (await images.single(await photo(sp.photo))).url : null;
  const row = await prisma.speaker.create({
    data: { fullNameFa: sp.fullNameFa, fullNameEn: sp.fullNameEn ?? null, headlineFa: sp.headlineFa, bioFa: sp.bioFa ?? null, photoUrl, createdBy: authorId },
    select: { id: true },
  });
  return row.id;
}

/** id of an event created by this file (or before), by slug */
async function eventId(slug: string) {
  const e = await prisma.event.findUnique({ where: { slug }, select: { id: true } });
  if (!e) throw new Error(`event "${slug}" not found`);
  return e.id;
}

/**
 * Text written here after a row was loaded (English for the /en landing): only the fields the row doesn't have yet
 * are filled in, so nothing typed in the panel since is overwritten. Returns what was filled.
 */
function missing<K extends string>(row: Record<NoInfer<K>, unknown>, wanted: Partial<Record<K, string>>) {
  const out: Partial<Record<K, string>> = {};
  for (const k of Object.keys(wanted) as K[]) if (wanted[k] && (row[k] === null || row[k] === '')) out[k] = wanted[k];
  return out;
}
const told = (what: string, filled: object) => (Object.keys(filled).length ? `${what}, English added` : what);

async function loadEvent(ev: EventItem, authorId: bigint) {
  const existing = await prisma.event.findUnique({ where: { slug: ev.slug }, include: { eventSessions: { select: { sessionType: true } } } });
  if (existing) {
    const data: Prisma.EventUpdateInput = missing(existing, {
      titleEn: ev.titleEn,
      summaryEn: ev.summaryEn,
      venueEn: ev.venueEn,
      descriptionEn: ev.descriptionEn && sanitizeBody(ev.descriptionEn.trim()),
    });
    const english = { ...data };
    const fixed: string[] = [];
    if (ev.wrong?.venueFa && existing.venueFa === ev.wrong.venueFa) {
      data.venueFa = ev.venueFa;
      fixed.push('venue');
    }
    if (ev.wrong?.venueEn && existing.venueEn === ev.wrong.venueEn) data.venueEn = ev.venueEn ?? null;
    // loaded before series existed: make it one, unless someone has set the number of parts in the panel since
    const series = !!ev.plannedSessions && existing.plannedSessions === null;
    if (series) Object.assign(data, { plannedSessions: ev.plannedSessions, seriesOpen: seriesOpenFor(ev.plannedSessions, existing.eventSessions) });
    if (!Object.keys(data).length) return console.log(`  event ${ev.slug}: exists, skipped`);
    await prisma.event.update({ where: { id: existing.id }, data });
    changed = true;
    return console.log(
      `  ${told(`event ${ev.slug}: exists${series ? `, now a series of ${ev.plannedSessions} parts` : ''}${fixed.length ? `, ${fixed.join(' and ')} corrected` : ''}`, english)}`,
    );
  }
  const sessions = ev.sessions.map((x) => ({ titleFa: x.titleFa, startsAt: tehran(x.startsAt), endsAt: tehran(x.endsAt) }));
  const cover = await images.single(await photo(ev.cover));
  const event = await prisma.event.create({
    data: {
      slug: ev.slug,
      eventType: ev.eventType,
      titleFa: ev.titleFa,
      titleEn: ev.titleEn ?? null,
      summaryFa: ev.summaryFa,
      summaryEn: ev.summaryEn ?? null,
      venueEn: ev.venueEn ?? null,
      descriptionFa: sanitizeBody(ev.descriptionFa.trim()),
      descriptionEn: ev.descriptionEn ? sanitizeBody(ev.descriptionEn.trim()) : null,
      venueFa: ev.venueFa,
      coverUrl: cover.url,
      startsAt: new Date(Math.min(...sessions.map((x) => x.startsAt.getTime()))),
      endsAt: new Date(Math.max(...sessions.map((x) => x.endsAt.getTime()))),
      registrationRequired: ev.registrationRequired,
      plannedSessions: ev.plannedSessions ?? null,
      seriesOpen: seriesOpenFor(
        ev.plannedSessions,
        sessions.map(() => ({ sessionType: 'session' })),
      ),
      status: 'published',
      createdBy: authorId,
      eventSessions: { create: sessions.map((x, i) => ({ ...x, sortOrder: i })) },
    },
    include: { eventSessions: { orderBy: { sortOrder: 'asc' }, select: { id: true } } },
  });
  for (const [i, sp] of ev.speakers.entries()) {
    const speakerId = await speaker(sp, authorId);
    await prisma.eventSpeaker.create({ data: { eventId: event.id, speakerId, sessionId: event.eventSessions[sp.session].id, role: 'speaker', sortOrder: i } });
  }
  changed = true;
  console.log(`  event ${ev.slug}: ${sessions.length} session(s), ${ev.speakers.length} speaker(s)`);
}

async function loadAlbum(a: Album) {
  const existing = await prisma.galleryAlbum.findUnique({ where: { slug: a.slug } });
  if (existing) {
    const english = missing(existing, { titleEn: a.titleEn });
    if (Object.keys(english).length) {
      await prisma.galleryAlbum.update({ where: { id: existing.id }, data: english });
      changed = true;
    }
    return console.log(`  ${told(`album ${a.slug}: exists`, english)}${Object.keys(english).length ? '' : ', skipped'}`);
  }
  const album = await prisma.galleryAlbum.create({
    data: { slug: a.slug, titleFa: a.titleFa, titleEn: a.titleEn ?? null, takenAt: new Date(a.takenAt), status: 'draft', eventId: a.event ? await eventId(a.event) : null },
  });
  let coverUrl: string | null = null;
  for (const [i, p] of a.photos.entries()) {
    const v = await images.gallery(await photo(p.file));
    await prisma.galleryPhoto.create({
      data: {
        albumId: album.id,
        urlOriginal: v.original.url,
        urlMedium: v.medium.url,
        urlThumb: v.thumb.url,
        width: v.original.width,
        height: v.original.height,
        captionFa: p.captionFa,
        sortOrder: i,
        status: 'ready',
      },
    });
    if (p.file === a.cover) coverUrl = v.medium.url;
  }
  // published only once every photo is in, so a failed run never leaves a half-empty public album
  await prisma.galleryAlbum.update({ where: { id: album.id }, data: { coverUrl, status: 'published' } });
  changed = true;
  console.log(`  album ${a.slug}: ${a.photos.length} photos`);
}

async function loadAchievement(a: Achievement) {
  const achievedAt = new Date(a.achievedAt);
  const existing = await prisma.achievement.findFirst({ where: { titleFa: a.titleFa, achievedAt } });
  if (existing) {
    const english = missing(existing, { titleEn: a.titleEn, rankLabelEn: a.rankLabelEn, descriptionEn: a.descriptionEn });
    if (Object.keys(english).length) {
      await prisma.achievement.update({ where: { id: existing.id }, data: english });
      changed = true;
    }
    return console.log(`  ${told(`achievement "${a.titleFa}": exists`, english)}${Object.keys(english).length ? '' : ', skipped'}`);
  }
  const img = await images.single(await photo(a.image));
  const { image: _image, achievedAt: _at, ...rest } = a;
  await prisma.achievement.create({ data: { ...rest, achievedAt, imageUrl: img.url } });
  changed = true;
  console.log(`  achievement "${a.titleFa}"`);
}

async function loadPost(n: NewsItem, authorId: bigint, categoryId: bigint | null) {
  const existing = await prisma.post.findUnique({ where: { slug: n.slug } });
  if (existing) {
    const english = missing(existing, { titleEn: n.titleEn, summaryEn: n.summaryEn });
    const data: Prisma.PostUpdateInput = { ...english };
    const redated = !!n.wrongPublishedAt && existing.publishedAt?.getTime() === tehran(n.wrongPublishedAt).getTime();
    if (redated) data.publishedAt = data.createdAt = tehran(n.publishedAt);
    if (Object.keys(data).length) {
      await prisma.post.update({ where: { id: existing.id }, data });
      changed = true;
    }
    return console.log(`  ${told(`post ${n.slug}: exists${redated ? ', date corrected' : ''}`, english)}${Object.keys(data).length ? '' : ', skipped'}`);
  }
  const cover = await images.single(await photo(n.cover));
  const bodyFa = sanitizeBody(n.bodyFa.trim());
  const tagIds = [];
  for (const [slug, nameFa] of n.tags) tagIds.push((await prisma.tag.upsert({ where: { slug }, update: {}, create: { slug, nameFa }, select: { id: true } })).id);
  const publishedAt = tehran(n.publishedAt);
  await prisma.post.create({
    data: {
      postType: n.postType ?? 'news',
      slug: n.slug,
      titleFa: n.titleFa,
      titleEn: n.titleEn ?? null,
      summaryFa: n.summaryFa,
      summaryEn: n.summaryEn ?? null,
      bodyFa,
      coverUrl: cover.url,
      categoryId,
      authorId,
      relatedEventId: n.relatedEvent ? await eventId(n.relatedEvent) : null,
      isFeatured: n.isFeatured,
      readingMinutes: readingMinutes(bodyFa),
      status: 'published',
      publishedAt,
      createdAt: publishedAt,
      updatedAt: publishedAt,
      postTags: { create: tagIds.map((tagId) => ({ tagId })) },
    },
  });
  changed = true;
  console.log(`  post ${n.slug}`);
}

/**
 * A course announced before it's published («به‌زودی»): draft, on the site with its planned syllabus and «خبرم کن».
 * Its videos are uploaded in the panel, and publishing it texts everyone waiting. An existing course is left as
 * it is (only empty English fields are filled), so nothing done in the panel since is undone.
 */
async function loadCourse(c: CourseItem, authorId: bigint) {
  const existing = await prisma.course.findUnique({ where: { slug: c.slug } });
  if (existing) {
    // its instructors still get what they lack (a photo added to this file later), never what was edited in the panel
    for (const sp of c.instructors) await speaker(sp, authorId);
    const english = missing(existing, { titleEn: c.titleEn, summaryEn: c.summaryEn });
    if (Object.keys(english).length) {
      await prisma.course.update({ where: { id: existing.id }, data: english });
      changed = true;
    }
    return console.log(`  ${told(`course ${c.slug}: exists`, english)}${Object.keys(english).length ? '' : ', skipped'}`);
  }
  for (const t of [c.summaryFa, c.summaryEn]) if (t.length > 500) throw new Error(`${c.slug}: summary is ${t.length} characters (max 500)`);
  const instructors = [];
  for (const sp of c.instructors) instructors.push(await speaker(sp, authorId));
  const cover = await images.single(await photo(c.cover));
  await prisma.course.create({
    data: {
      slug: c.slug,
      titleFa: c.titleFa,
      titleEn: c.titleEn,
      summaryFa: c.summaryFa,
      summaryEn: c.summaryEn,
      descriptionFa: sanitizeBody(c.descriptionFa.trim()),
      outcomesFa: c.outcomesFa ?? null,
      prerequisitesFa: c.prerequisitesFa ?? null,
      coverUrl: cover.url,
      level: c.level,
      contentLang: 'fa',
      price: BigInt(c.priceToman) * 10n,
      hasCertificate: c.hasCertificate,
      delivery: c.delivery,
      status: 'draft',
      announcedAt: new Date(),
      createdBy: authorId,
      courseInstructors: { create: instructors.map((speakerId, i) => ({ speakerId, canEdit: false, sortOrder: i })) },
      courseSections: {
        create: c.sections.map((s, i) => ({ titleFa: s.titleFa, sortOrder: i, courseLessons: { create: s.lessons.map((titleFa, j) => ({ titleFa, sortOrder: j })) } })),
      },
    },
  });
  changed = true;
  console.log(`  course ${c.slug}: «به‌زودی», ${c.sections.reduce((n, s) => n + s.lessons.length, 0)} planned lessons`);
}

/** The council's members, matched by Persian name; an existing one only gets what it lacks (photo, English text). */
async function loadTeam() {
  const group = await prisma.teamGroup.findUnique({ where: { slug: 'council' }, select: { id: true } });
  if (!group) return console.log('team: no «council» group (renamed in the panel?), skipped');
  await reorderTeam(group.id);
  // the secretaries' heading link, as the first migration wrote it, in the site's formal voice; one edited in the panel stays
  const worded = await prisma.teamGroup.updateMany({ where: { slug: 'secretary', linkLabelFa: 'دبیر شو' }, data: { linkLabelFa: 'همکاری به‌عنوان دبیر' } });
  if (worded.count) changed = true;
  for (const [i, m] of TEAM.entries()) {
    const found = await prisma.teamMember.findFirst({ where: { fullNameFa: m.fullNameFa } });
    if (found) {
      const data: Prisma.TeamMemberUpdateInput = {};
      if (!found.photoUrl) data.photoUrl = (await images.single(await photo(m.photo))).url;
      if (!found.fullNameEn) data.fullNameEn = m.fullNameEn;
      if (!found.positionEn) data.positionEn = m.positionEn;
      if (Object.keys(data).length) {
        await prisma.teamMember.update({ where: { id: found.id }, data });
        changed = true;
      }
      continue;
    }
    const photoUrl = (await images.single(await photo(m.photo))).url;
    await prisma.teamMember.create({
      data: { fullNameFa: m.fullNameFa, fullNameEn: m.fullNameEn, positionFa: m.positionFa, positionEn: m.positionEn, photoUrl, groupId: group.id, sortOrder: i },
    });
    console.log(`team: ${m.fullNameFa}`);
    changed = true;
  }
}

/** The council as an earlier load left it, in its order; Amirkia has since left it. */
const TEAM_EARLIER = ['سینا فخری', 'رضا علی‌اکبری', 'تایماز مهدی‌زاده', 'آروین ثقفی', 'امیرکیا حاجی‌پور'];

/**
 * A council still exactly as the earlier load left it (same people, same order, nobody edited in the panel)
 * gets the new order and loses the member who left; one the panel has touched is left alone.
 */
async function reorderTeam(groupId: bigint) {
  const rows = await prisma.teamMember.findMany({ where: { groupId }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: { id: true, fullNameFa: true, sortOrder: true } });
  const untouched = rows.length === TEAM_EARLIER.length && rows.every((r, i) => r.fullNameFa === TEAM_EARLIER[i] && r.sortOrder === i);
  if (!untouched) return;
  for (const r of rows) {
    const at = TEAM.findIndex((m) => m.fullNameFa === r.fullNameFa);
    if (at < 0) await prisma.teamMember.delete({ where: { id: r.id } });
    else if (at !== r.sortOrder) await prisma.teamMember.update({ where: { id: r.id }, data: { sortOrder: at } });
  }
  console.log('team: reordered, the member who left removed');
  changed = true;
}

async function loadSettings(authorId: bigint) {
  for (const [settingKey, valueFa] of SETTINGS) {
    const found = await prisma.siteSetting.findUnique({ where: { settingKey } });
    // the addresses are the same in both languages
    if (found?.valueFa) {
      if (!found.valueEn && found.valueFa === valueFa) {
        await prisma.siteSetting.update({ where: { settingKey }, data: { valueEn: valueFa } });
        changed = true;
      }
      continue;
    }
    await prisma.siteSetting.upsert({
      where: { settingKey },
      create: { settingKey, valueFa, valueEn: valueFa, updatedBy: authorId },
      update: { valueFa, valueEn: valueFa, updatedBy: authorId },
    });
    console.log(`setting: ${settingKey}`);
    changed = true;
  }
}

/** The first questions of each page (content-faqs.ts), for a page that has none yet: what an admin wrote or removed stays as it is. */
async function loadFaqs() {
  for (const [page, items] of Object.entries(FAQS)) {
    if (await prisma.faq.count({ where: { page } })) {
      // already there: a question still in its first wording gets the current one (an edited one stays as edited)
      let reworded = 0;
      const before = [FAQS_EARLIER[page as keyof typeof FAQS] ?? [], FAQS_FORMAL_1[page as keyof typeof FAQS] ?? []];
      for (const earlier of before)
        for (const [i, old] of earlier.entries()) {
          const now = items[i];
          if (!old || !now) continue;
          if (now.q !== old.q || now.a !== old.a) {
            const r = await prisma.faq.updateMany({ where: { page, questionFa: old.q, answerFa: old.a }, data: { questionFa: now.q, answerFa: now.a } });
            reworded += r.count;
          }
          const en = old as { qEn?: string; aEn?: string };
          if (en.qEn && en.aEn && now.qEn && now.aEn && (now.qEn !== en.qEn || now.aEn !== en.aEn)) {
            const r = await prisma.faq.updateMany({ where: { page, questionEn: en.qEn, answerEn: en.aEn }, data: { questionEn: now.qEn, answerEn: now.aEn } });
            reworded += r.count;
          }
        }
      if (reworded) {
        console.log(`faqs: ${page}, ${reworded} reworded`);
        changed = true;
      }
      // and the English of a question still asked in the same words, where it has none yet
      let added = 0;
      for (const f of items.filter((x) => x.qEn && x.aEn)) {
        const r = await prisma.faq.updateMany({ where: { page, questionFa: f.q, questionEn: null, answerEn: null }, data: { questionEn: f.qEn, answerEn: f.aEn } });
        added += r.count;
      }
      if (added) {
        console.log(`faqs: ${page}, English added to ${added}`);
        changed = true;
      }
      continue;
    }
    await prisma.faq.createMany({
      data: items.map((f, i) => ({ page, questionFa: f.q, answerFa: f.a, questionEn: f.qEn ?? null, answerEn: f.aEn ?? null, sortOrder: i })),
    });
    console.log(`faqs: ${page} (${items.length})`);
    changed = true;
  }
}

/** Text first loaded with a mistake, and its correction: only a row that still has the old text is changed. */
const CORRECTIONS = [
  // Professor Jabehdar translated these books (in his own words at the ceremony), he didn't write them
  { old: 'مؤلف کتاب‌های «نظریهٔ اساسی مدارها و شبکه‌ها»', fixed: 'مترجم کتاب‌های «نظریهٔ اساسی مدارها و شبکه‌ها»' },
  { old: 'is the author of textbooks on the basic theory', fixed: 'translated the Persian editions of textbooks on the basic theory' },
];

/** Persian items with their English, one for one; a list that doesn't line up is a mistake in content-en.ts. */
function pairUp<A, B>(what: string, fa: A[] | undefined, en: B[]): [A, B][] {
  if (!fa || fa.length !== en.length) throw new Error(`content-en.ts: ${what} has ${en.length} English item(s) for ${fa?.length ?? 'no'} Persian`);
  return fa.map((x, i) => [x, en[i]]);
}

/**
 * The English of content-en.ts, written into every field that is still empty (so nothing typed in the panel is
 * overwritten), plus the corrections above. Runs on every load, for rows loaded now and before.
 */
async function fillEnglish() {
  let n = 0;
  const count = (r: { count: number }) => (n += r.count);
  for (const { old, fixed } of CORRECTIONS) {
    n += await prisma.$executeRaw`UPDATE events SET description_fa = replace(description_fa, ${old}, ${fixed}) WHERE description_fa LIKE '%' || ${old} || '%'`;
    n += await prisma.$executeRaw`UPDATE events SET description_en = replace(description_en, ${old}, ${fixed}) WHERE description_en LIKE '%' || ${old} || '%'`;
    n += await prisma.$executeRaw`UPDATE speakers SET bio_fa = replace(bio_fa, ${old}, ${fixed}) WHERE bio_fa LIKE '%' || ${old} || '%'`;
  }
  for (const [slug, body] of Object.entries(POST_BODY_EN)) count(await prisma.post.updateMany({ where: { slug, bodyEn: null }, data: { bodyEn: sanitizeBody(body.trim()) } }));
  for (const [slug, html] of Object.entries(EVENT_DESCRIPTION_EN))
    count(await prisma.event.updateMany({ where: { slug, descriptionEn: null }, data: { descriptionEn: sanitizeBody(html.trim()) } }));
  // sessions, captions and syllabus lines are matched by their Persian text, so one an admin renamed or moved
  // since keeps whatever it has
  for (const [slug, titles] of Object.entries(SESSION_TITLES_EN)) {
    const fa = pairUp(
      `sessions of ${slug}`,
      [...EVENTS, ...TALKS].find((e) => e.slug === slug)?.sessions.map((x) => x.titleFa),
      titles,
    );
    for (const [titleFa, titleEn] of fa) count(await prisma.eventSession.updateMany({ where: { event: { slug }, titleFa, titleEn: null }, data: { titleEn } }));
  }
  for (const [slug, titleEn] of Object.entries(ALBUM_TITLE_EN)) count(await prisma.galleryAlbum.updateMany({ where: { slug, titleEn: null }, data: { titleEn } }));
  for (const [slug, captions] of Object.entries(CAPTIONS_EN)) {
    const fa = pairUp(
      `captions of ${slug}`,
      [...NEWS, ...POSTS].find((x) => x.album?.slug === slug)?.album?.photos.map((x) => x.captionFa),
      captions,
    );
    for (const [captionFa, captionEn] of fa) count(await prisma.galleryPhoto.updateMany({ where: { album: { slug }, captionFa, captionEn: null }, data: { captionEn } }));
  }
  for (const [fa, v] of Object.entries(SPEAKER_EN)) {
    count(await prisma.speaker.updateMany({ where: { fullNameFa: fa, fullNameEn: null }, data: { fullNameEn: v.fullNameEn } }));
    count(await prisma.speaker.updateMany({ where: { fullNameFa: fa, headlineEn: null }, data: { headlineEn: v.headlineEn } }));
    if (v.bioEn) count(await prisma.speaker.updateMany({ where: { fullNameFa: fa, bioEn: null, bioFa: { not: null } }, data: { bioEn: v.bioEn } }));
  }
  for (const [slug, nameEn] of Object.entries(TAG_EN)) count(await prisma.tag.updateMany({ where: { slug, nameEn: null }, data: { nameEn } }));
  for (const [slug, c] of Object.entries(COURSE_EN)) {
    const item = COURSES.find((x) => x.slug === slug);
    const sections = pairUp(`sections of ${slug}`, item?.sections, c.sections);
    const course = await prisma.course.findUnique({ where: { slug }, select: { id: true } });
    if (!course) continue;
    count(await prisma.course.updateMany({ where: { id: course.id, descriptionEn: null }, data: { descriptionEn: sanitizeBody(c.descriptionEn.trim()) } }));
    if (c.outcomesEn) count(await prisma.course.updateMany({ where: { id: course.id, outcomesEn: null, outcomesFa: { not: null } }, data: { outcomesEn: c.outcomesEn } }));
    if (c.prerequisitesEn)
      count(await prisma.course.updateMany({ where: { id: course.id, prerequisitesEn: null, prerequisitesFa: { not: null } }, data: { prerequisitesEn: c.prerequisitesEn } }));
    for (const [fa, en] of sections) {
      count(await prisma.courseSection.updateMany({ where: { courseId: course.id, titleFa: fa.titleFa, titleEn: null }, data: { titleEn: en.titleEn } }));
      for (const [titleFa, titleEn] of pairUp(`lessons of ${slug} / ${fa.titleFa}`, fa.lessons, en.lessons))
        count(await prisma.courseLesson.updateMany({ where: { section: { courseId: course.id }, titleFa, titleEn: null }, data: { titleEn } }));
    }
  }
  if (n) {
    console.log(`English: ${n} field(s) filled in`);
    changed = true;
  }
}

async function main() {
  const authorId = await author();
  const categoryId = await newsCategory();
  for (const ev of [...EVENTS, ...TALKS]) {
    console.log(ev.slug);
    await loadEvent(ev, authorId);
  }
  const blogCategory = await newsCategory('blog');
  for (const n of [...NEWS, ...POSTS]) {
    for (const t of [n.summaryFa, n.summaryEn ?? '']) if (t.length > 500) throw new Error(`${n.slug}: summary is ${t.length} characters (max 500)`);
    console.log(n.slug);
    if (n.album) await loadAlbum(n.album);
    if (n.achievement) await loadAchievement(n.achievement);
    await loadPost(n, authorId, n.postType === 'blog' ? blogCategory : categoryId);
  }
  for (const c of COURSES) {
    console.log(c.slug);
    await loadCourse(c, authorId);
  }
  await loadTeam();
  await loadSettings(authorId);
  await loadFaqs();
  await fillEnglish();
  if (changed) await refreshSite();
  console.log('Done.');
}

/** Rows written straight to the database skip the API's cache refresh: ask the site for it, like the API does. */
async function refreshSite() {
  const url = env.FRONTEND_REVALIDATE_URL;
  const secret = env.FRONTEND_REVALIDATE_SECRET;
  if (!url || !secret) return console.log('FRONTEND_REVALIDATE_URL not set: the site shows the new content within an hour.');
  const body = JSON.stringify({ tags: ['posts', 'gallery', 'events', 'speakers', 'achievements', 'courses', 'team', 'site', 'faqs'] });
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-ieee-signature': signRevalidate(secret, body) },
      body,
      signal: AbortSignal.timeout(8_000),
    });
    console.log(r.ok ? 'Site cache refreshed.' : `Site cache refresh answered ${r.status}: the site shows the new content within an hour.`);
  } catch (e) {
    console.log(`Site cache refresh failed (${(e as Error).message}): the site shows the new content within an hour.`);
  }
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
