/**
 * Real site content that ships with the repo: news posts with their photo albums, and achievements.
 *
 *   npm run db:content -w backend
 *
 * Safe to run again: a post, album or achievement that already exists (same slug / same title and date) is skipped,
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

const env = validateEnv(process.env);
const prisma = new PrismaClient({ adapter: pgAdapter(env.DATABASE_URL) });
const cfg = { get: (k: keyof typeof env) => env[k], isProd: env.NODE_ENV === 'production' } as unknown as AppConfig;
const images = new ImagesService(new StorageService(cfg));

const MEDIA = join(__dirname, 'media');
const photo = (file: string) => readFile(join(MEDIA, file));
/** Tehran wall-clock time → Date (Iran has no DST since 1402). */
const tehran = (isoLocal: string) => new Date(`${isoLocal}+03:30`);

interface Album {
  slug: string;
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
  album?: Album;
  achievement?: Achievement;
}

// ─── content ────────────────────────────────────────────────────────────────────────────────────────────────

const SHAB_ELM_ALBUM = 'shab-elm-tabriz-1405';
const HAREKAT_ALBUM = 'harekat-19-tabriz-1405';

const NEWS: NewsItem[] = [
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

async function loadAlbum(a: Album) {
  if (await prisma.galleryAlbum.findUnique({ where: { slug: a.slug } })) return console.log(`  album ${a.slug}: exists, skipped`);
  const album = await prisma.galleryAlbum.create({ data: { slug: a.slug, titleFa: a.titleFa, takenAt: new Date(a.takenAt), status: 'draft' } });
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
  console.log(`  album ${a.slug}: ${a.photos.length} photos`);
}

async function loadAchievement(a: Achievement) {
  const achievedAt = new Date(a.achievedAt);
  if (await prisma.achievement.findFirst({ where: { titleFa: a.titleFa, achievedAt } })) return console.log(`  achievement "${a.titleFa}": exists, skipped`);
  const img = await images.single(await photo(a.image));
  const { image: _image, achievedAt: _at, ...rest } = a;
  await prisma.achievement.create({ data: { ...rest, achievedAt, imageUrl: img.url } });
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
      isFeatured: n.isFeatured,
      readingMinutes: readingMinutes(bodyFa),
      status: 'published',
      publishedAt,
      createdAt: publishedAt,
      updatedAt: publishedAt,
      postTags: { create: tagIds.map((tagId) => ({ tagId })) },
    },
  });
  console.log(`  post ${n.slug}`);
}

async function main() {
  const authorId = await author();
  const categoryId = await newsCategory();
  for (const n of NEWS) {
    if (n.summaryFa.length > 500) throw new Error(`${n.slug}: summary is ${n.summaryFa.length} characters (max 500)`);
    console.log(n.slug);
    if (n.album) await loadAlbum(n.album);
    if (n.achievement) await loadAchievement(n.achievement);
    await loadPost(n, authorId, categoryId);
  }
  console.log('Done.');
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
