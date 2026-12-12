/**
 * Real site content that ships with the repo: events, news posts with their photo albums, and achievements.
 *
 *   npm run db:content -w backend
 *
 * Safe to run again: an event, post, album or achievement that already exists (same slug / same title and date) is skipped,
 * so content edited later in the admin panel is never overwritten. Pictures go through ImagesService exactly like
 * an admin upload (EXIF dropped, WebP, original/medium/thumb), into whatever storage the .env points at (local or S3).
 * Needs a super admin (npm run db:seed with SEED_SUPER_ADMIN_PHONE): posts are published under that account.
 */
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pgAdapter } from '../src/prisma/adapter';
import { PrismaClient } from '../src/generated/prisma/client';
import { validateEnv } from '../src/config/env';
import type { AppConfig } from '../src/config/app-config';
import { StorageService } from '../src/storage/storage.service';
import { ImagesService } from '../src/storage/images.service';
import { readingMinutes, sanitizeBody } from '../src/common/utils/html';
import { signRevalidate } from '../src/frontend/revalidate.service';
import { seriesOpenFor } from '../src/events/series';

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
  takenAt: string; // yyyy-mm-dd
  /** the photo (by file) that becomes the album cover */
  cover: string;
  photos: { file: string; captionFa: string }[];
}

interface Achievement {
  titleFa: string;
  descriptionFa: string;
  competitionName: string;
  rankLabelFa: string;
  people: string;
  achievedAt: string; // yyyy-mm-dd
  image: string;
  isFeatured: boolean;
}

interface NewsItem {
  slug: string;
  titleFa: string;
  summaryFa: string;
  /** HTML; run through the same sanitizer as the admin editor */
  bodyFa: string;
  cover: string;
  publishedAt: string; // Tehran local time
  isFeatured: boolean;
  tags: [slug: string, nameFa: string][];
  /** the event (by slug) this post reports on; the event page lists it */
  relatedEvent?: string;
  album?: Album;
  achievement?: Achievement;
}

interface EventItem {
  slug: string;
  eventType: 'workshop' | 'class' | 'conference' | 'competition' | 'webinar' | 'visit' | 'other';
  titleFa: string;
  titleEn?: string;
  summaryFa: string;
  /** HTML; run through the same sanitizer as the admin editor */
  descriptionFa: string;
  venueFa: string;
  cover: string;
  /** false = open entry: no registration box, anyone can come */
  registrationRequired: boolean;
  /** a series: how many parts it will have; the later ones get their sessions from the admin panel once dated */
  plannedSessions?: number;
  sessions: { titleFa: string; startsAt: string; endsAt: string }[]; // Tehran local time
  speakers: { fullNameFa: string; headlineFa: string; photo: string; session: number }[]; // session = index in sessions
}

// ─── content ────────────────────────────────────────────────────────────────────────────────────────────────

const EVENTS: EventItem[] = [
  {
    slug: 'yol',
    eventType: 'conference',
    titleFa: 'سلسله‌نشست‌های یول | مسیری برای آینده',
    titleEn: 'YOL: A Path to the Future',
    summaryFa:
      'سلسله‌نشست‌هایی در پنج قسمت که در هر قسمت، یک چهرهٔ موفق صنعت از مسیر حرفه‌ای پس از دانشگاه می‌گوید؛ از کار در صنعت تا ثبت اختراع، سرمایه‌گذاری و ورود به بازار کار. ورود برای همه آزاد و رایگان است.',
    descriptionFa: `
<p>«یول» در زبان ترکی به معنای «راه» است. این سلسله‌نشست‌ها را شاخهٔ دانشجویی IEEE دانشگاه تبریز با همکاری انجمن علمی مهندسی کامپیوتر برگزار می‌کند تا دانشجویان، پیش از پایان تحصیل، با مسیرهای پیش رو آشنا شوند.</p>
<p>در هر قسمت، یکی از چهره‌های موفق صنعت و کارآفرینی از تجربهٔ خود می‌گوید: کار در پروژه‌های صنعتی، ثبت اختراع، سرمایه‌گذاری و ورود به بازار کار. این مجموعه در پنج قسمت برگزار می‌شود.</p>
<h2>شرکت در نشست‌ها</h2>
<p>شرکت در نشست‌ها برای همهٔ علاقه‌مندان آزاد و رایگان است و نیازی به ثبت‌نام ندارد. نشست‌ها در تالار خداپناه دانشکدهٔ مهندسی برق و کامپیوتر برگزار می‌شوند.</p>
<p>با توجه به مجازی شدن کلاس‌های دانشگاه، زمان نشست‌های بعدی متعاقباً از طریق همین صفحه و کانال‌های شاخه اعلام خواهد شد.</p>`,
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
    summaryFa:
      'جشن روز جهانی IEEE با همکاری شاخه‌های دانشجویی IEEE دانشگاه تبریز و دانشگاه صنعتی سهند، در صد و چهل و یکمین سالگرد نخستین گردهمایی اعضای IEEE و با شعار جهانی «بهره‌گیری از فناوری برای فردایی بهتر».',
    descriptionFa: `
<p>روز IEEE هر سال در نخستین سه‌شنبهٔ ماه اکتبر، به یاد نخستین گردهمایی اعضای IEEE برای تبادل ایده‌های فنی در سال ۱۸۸۴، در سراسر جهان گرامی داشته می‌شود. شاخهٔ دانشجویی IEEE دانشگاه تبریز جشن سال ۲۰۲۵ این روز را با همکاری شاخهٔ دانشجویی IEEE دانشگاه صنعتی سهند و با شعار جهانی «بهره‌گیری از فناوری برای فردایی بهتر» (<span dir="ltr" lang="en">Leveraging Technology for a Better Tomorrow</span>) برگزار کرد.</p>
<p>برنامهٔ جشن شامل سخنرانی معرفی IEEE، برش کیک صد و چهل و یکمین سالگرد و پذیرایی بود.</p>`,
    venueFa: 'تالار خداپناه، دانشکدهٔ مهندسی برق و کامپیوتر دانشگاه تبریز',
    cover: 'ieee-day-1404/event-cover.jpg',
    registrationRequired: true,
    // the day is known (Thursday 17 Mehr 1404); the hours are not, so the panel should correct them if someone has them
    sessions: [{ titleFa: 'جشن روز جهانی IEEE', startsAt: '2025-10-09T10:00:00', endsAt: '2025-10-09T12:00:00' }],
    speakers: [],
  },
];

const SHAB_ELM_ALBUM = 'shab-elm-tabriz-1405';
const HAREKAT_ALBUM = 'harekat-19-tabriz-1405';

const NEWS: NewsItem[] = [
  {
    slug: 'ieee-day-2025-tabriz-sahand',
    titleFa: 'جشن روز جهانی IEEE با همکاری شاخه‌های دانشجویی دانشگاه تبریز و دانشگاه صنعتی سهند برگزار شد',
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
    summaryFa:
      'شاخهٔ دانشجویی IEEE دانشگاه تبریز همراه با انجمن علمی مهندسی کامپیوتر، از ۱۵ تا ۱۹ آذر ۱۴۰۵ در غرفهٔ دانشکدهٔ مهندسی برق و کامپیوتر در بخش درون‌دانشگاهی نوزدهمین جشنوارهٔ حرکت حضور داشت و دستاوردهای اعضای خود را در حوزه‌های رباتیک، حفاظت از شبکهٔ برق، مخابرات و نرم‌افزار ارائه کرد.',
    bodyFa: `
<p>بخش درون‌دانشگاهی نوزدهمین جشنوارهٔ حرکت، جشنوارهٔ ویژهٔ دستاوردهای انجمن‌های علمی دانشجویی، از ۱۵ تا ۱۹ آذر ۱۴۰۵ در ساختمان امور دانشجویان دانشگاه تبریز برگزار شد. در این دوره، غرفه‌ها بر اساس دانشکده سازمان‌دهی شده بودند و شاخهٔ دانشجویی IEEE دانشگاه تبریز همراه با انجمن علمی مهندسی کامپیوتر (CEA) در غرفهٔ مشترک دانشکدهٔ مهندسی برق و کامپیوتر حضور داشت.</p>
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
];

// ─── loader ─────────────────────────────────────────────────────────────────────────────────────────────────

async function author() {
  const r = await prisma.userRole.findFirst({ where: { role: { roleKey: 'super_admin' } }, orderBy: { id: 'asc' }, select: { userId: true } });
  if (!r) throw new Error('No super admin yet: run `npm run db:seed -w backend` with SEED_SUPER_ADMIN_PHONE set, then run this again.');
  return r.userId;
}

async function newsCategory() {
  for (const slug of ['event-news', 'news']) {
    const c = await prisma.postCategory.findFirst({ where: { slug, postType: 'news' }, select: { id: true } });
    if (c) return c.id;
  }
  return null; // no category yet: pick one later in the panel
}

/** id of an event created by this file (or before), by slug */
async function eventId(slug: string) {
  const e = await prisma.event.findUnique({ where: { slug }, select: { id: true } });
  if (!e) throw new Error(`event "${slug}" not found`);
  return e.id;
}

async function loadEvent(ev: EventItem, authorId: bigint) {
  const existing = await prisma.event.findUnique({ where: { slug: ev.slug }, include: { eventSessions: { select: { sessionType: true } } } });
  if (existing) {
    // loaded before series existed: make it one, unless someone has set the number of parts in the panel since
    if (ev.plannedSessions && existing.plannedSessions === null) {
      await prisma.event.update({
        where: { id: existing.id },
        data: { plannedSessions: ev.plannedSessions, seriesOpen: seriesOpenFor(ev.plannedSessions, existing.eventSessions) },
      });
      changed = true;
      return console.log(`  event ${ev.slug}: exists, now a series of ${ev.plannedSessions} parts`);
    }
    return console.log(`  event ${ev.slug}: exists, skipped`);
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
      descriptionFa: sanitizeBody(ev.descriptionFa.trim()),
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
    let speaker = await prisma.speaker.findFirst({ where: { fullNameFa: sp.fullNameFa }, select: { id: true } });
    if (!speaker) {
      const img = await images.single(await photo(sp.photo));
      speaker = await prisma.speaker.create({ data: { fullNameFa: sp.fullNameFa, headlineFa: sp.headlineFa, photoUrl: img.url, createdBy: authorId }, select: { id: true } });
    }
    await prisma.eventSpeaker.create({ data: { eventId: event.id, speakerId: speaker.id, sessionId: event.eventSessions[sp.session].id, role: 'speaker', sortOrder: i } });
  }
  changed = true;
  console.log(`  event ${ev.slug}: ${sessions.length} session(s), ${ev.speakers.length} speaker(s)`);
}

async function loadAlbum(a: Album) {
  if (await prisma.galleryAlbum.findUnique({ where: { slug: a.slug } })) return console.log(`  album ${a.slug}: exists, skipped`);
  const album = await prisma.galleryAlbum.create({
    data: { slug: a.slug, titleFa: a.titleFa, takenAt: new Date(a.takenAt), status: 'draft', eventId: a.event ? await eventId(a.event) : null },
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
  if (await prisma.achievement.findFirst({ where: { titleFa: a.titleFa, achievedAt } })) return console.log(`  achievement "${a.titleFa}": exists, skipped`);
  const img = await images.single(await photo(a.image));
  const { image: _image, achievedAt: _at, ...rest } = a;
  await prisma.achievement.create({ data: { ...rest, achievedAt, imageUrl: img.url } });
  changed = true;
  console.log(`  achievement "${a.titleFa}"`);
}

async function loadPost(n: NewsItem, authorId: bigint, categoryId: bigint | null) {
  if (await prisma.post.findUnique({ where: { slug: n.slug } })) return console.log(`  post ${n.slug}: exists, skipped`);
  const cover = await images.single(await photo(n.cover));
  const bodyFa = sanitizeBody(n.bodyFa.trim());
  const tagIds = [];
  for (const [slug, nameFa] of n.tags) tagIds.push((await prisma.tag.upsert({ where: { slug }, update: {}, create: { slug, nameFa }, select: { id: true } })).id);
  const publishedAt = tehran(n.publishedAt);
  await prisma.post.create({
    data: {
      postType: 'news',
      slug: n.slug,
      titleFa: n.titleFa,
      summaryFa: n.summaryFa,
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

async function main() {
  const authorId = await author();
  const categoryId = await newsCategory();
  for (const ev of EVENTS) {
    console.log(ev.slug);
    await loadEvent(ev, authorId);
  }
  for (const n of NEWS) {
    if (n.summaryFa.length > 500) throw new Error(`${n.slug}: summary is ${n.summaryFa.length} characters (max 500)`);
    console.log(n.slug);
    if (n.album) await loadAlbum(n.album);
    if (n.achievement) await loadAchievement(n.achievement);
    await loadPost(n, authorId, categoryId);
  }
  if (changed) await refreshSite();
  console.log('Done.');
}

/** Rows written straight to the database skip the API's cache refresh: ask the site for it, like the API does. */
async function refreshSite() {
  const url = env.FRONTEND_REVALIDATE_URL;
  const secret = env.FRONTEND_REVALIDATE_SECRET;
  if (!url || !secret) return console.log('FRONTEND_REVALIDATE_URL not set: the site shows the new content within an hour.');
  const body = JSON.stringify({ tags: ['posts', 'gallery', 'events', 'speakers', 'achievements'] });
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
