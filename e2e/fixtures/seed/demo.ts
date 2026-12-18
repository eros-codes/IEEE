/**
 * Made-up content for the UI tests only (never the site): events of every kind, a conference with an agenda and
 * sponsors, a live competition with a leaderboard, news, the magazine and the podcast, team, achievements, a banner,
 * an election, and the test users 09900000001…08. The tests' setup runs it on their own fresh database.
 * Dates are relative to today, so "upcoming / ongoing / past" stay meaningful whenever it runs.
 *
 * Refuses in production and on a database that already has events (so it never mixes with real content).
 */
import 'dotenv/config';
import { pgAdapter } from '../../../backend/src/prisma/adapter';
import { PrismaClient } from '../../../backend/src/generated/prisma/client';
import { addEnglish } from './demo-en';

if (process.env.NODE_ENV === 'production') {
  console.error('the test fixtures are for development databases only');
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: pgAdapter(process.env.DATABASE_URL!) });

const DAY = 86_400_000;
/** Today + d days at hh:mm Tehran time (UTC+3:30). */
function at(d: number, hh = 9, mm = 0) {
  const t = new Date(Date.now() + d * DAY);
  const tehran = new Date(t.getTime() + 3.5 * 3_600_000);
  return new Date(Date.UTC(tehran.getUTCFullYear(), tehran.getUTCMonth(), tehran.getUTCDate(), hh, mm) - 3.5 * 3_600_000);
}
const toman = (t: number) => BigInt(t * 10); // prices are stored in Rials

async function main() {
  if ((await prisma.event.count()) > 0) {
    console.log('There are events already — the test fixtures only fill an empty database. Nothing changed.');
    return;
  }
  const admin = await prisma.user.findFirst({ where: { userRoles: { some: { role: { roleKey: 'super_admin' } } } } });
  if (!admin) throw new Error('Run npm run db:seed first (it creates the super admin)');

  // ── people ──
  const sp = async (fullNameFa: string, headlineFa: string, bioFa?: string) =>
    prisma.speaker.create({ data: { fullNameFa, headlineFa, bioFa: bioFa ?? null, createdBy: admin.id } });
  const sara = await sp('مهندس سارا محمدی', 'طراح سخت‌افزار، ۸ سال تجربه', 'طراح برد در صنعت خودرو؛ بیش از ۴۰ برد چندلایه طراحی و تولید کرده.');
  const ali = await sp('علی رضایی', 'دستیار آموزشی · دانشجوی ارشد الکترونیک');
  const negar = await sp('دکتر نگار امینی', 'عضو هیئت علمی، گروه قدرت');
  const pouya = await sp('دکتر پویا شریفی', 'پژوهشگر یادگیری ماشین');
  const host = await sp('دکتر حسین کریمی', 'رئیس بخش ایران IEEE');
  const reza = await sp('دکتر رضا کریمی', 'دانشیار مهندسی کامپیوتر');
  const nima = await sp('مهندس نیما احمدی', 'توسعه‌دهندهٔ سیستم‌های نهفته');

  // demo participants for the competition (phones 0990000xxxx)
  const people: bigint[] = [];
  const names = [
    ['کیان', 'رحیمی'],
    ['ترانه', 'جعفری'],
    ['آرش', 'قاسمی'],
    ['نازنین', 'حیدری'],
    ['بردیا', 'صالحی'],
    ['پریا', 'نوروزی'],
    ['سینا', 'کاظمی'],
    ['هستی', 'مرادی'],
  ];
  for (const [i, [f, l]] of names.entries()) {
    const u = await prisma.user.upsert({
      where: { phone: `0990000${String(i + 1).padStart(4, '0')}` },
      update: {},
      create: { phone: `0990000${String(i + 1).padStart(4, '0')}`, phoneVerifiedAt: new Date(), email: `demo${i + 1}@example.com`, firstNameFa: f, lastNameFa: l },
    });
    people.push(u.id);
  }

  const sponsors = await Promise.all(
    [
      ['شرکت توزیع برق تبریز', 'gold'],
      ['پارک علم و فناوری آذربایجان شرقی', 'gold'],
      ['الکترو پارس', 'silver'],
      ['ربات‌سازان آذر', 'silver'],
      ['نوآوران شبکه', 'partner'],
      ['رادیو دانشگاه', 'media'],
    ].map(([nameFa, tier], i) => prisma.sponsor.create({ data: { nameFa, tier, sortOrder: i } })),
  );

  // ── events ──
  const base = { status: 'published', createdBy: admin.id };

  const kicad = await prisma.event.create({
    data: {
      ...base,
      slug: 'kicad-pcb-workshop',
      eventType: 'class',
      titleFa: 'کارگاه طراحی PCB با KiCad از صفر',
      titleEn: 'PCB Design with KiCad from Scratch',
      summaryFa: 'از شماتیک تا سفارش ساخت برد؛ شش جلسهٔ عملی که آخرش یه برد ESP32 کامل طراحی می‌کنی و فایل‌هاش رو برای ساخت می‌فرستی.',
      level: 'beginner',
      outcomesFa: 'رسم شماتیک حرفه‌ای\nساخت فوت‌پرینت قطعه\nقوانین DRC و ERC\nمسیریابی دولایه\nخروجی Gerber و BOM\nپروژهٔ واقعی ESP32',
      descriptionFa:
        '<p>این کارگاه برای دانشجوهاییه که مدار رو بلدن ولی تا حالا برد طراحی نکردن. هر جلسه یه بخش از مسیر طراحی رو با هم جلو می‌بریم و تمرین هفتگی داره.</p><p>لپ‌تاپ با <strong>KiCad 8</strong> نصب‌شده همراه داشته باشید.</p>',
      venueFa: 'کلاس ۲۰۳ دانشکده برق و کامپیوتر',
      startsAt: at(3, 16),
      endsAt: at(3 + 35, 18),
      registrationClosesAt: at(2, 23, 59),
      capacity: 120,
      price: 0n,
      hasCertificate: true,
      certificateMinAttendance: 5,
      isFeatured: false,
      eventSessions: {
        create: [
          'آشنایی با KiCad و رسم شماتیک',
          'کتابخانهٔ قطعات و فوت‌پرینت',
          'چیدمان قطعات و قوانین طراحی (DRC)',
          'مسیریابی و لایه‌های مس',
          'خروجی Gerber و سفارش ساخت',
          'پروژهٔ نهایی: برد ESP32',
        ].map((titleFa, i) => ({ titleFa, startsAt: at(3 + i * 7, 16), endsAt: at(3 + i * 7, 18), venueFa: 'کلاس ۲۰۳', sortOrder: i })),
      },
      eventSpeakers: {
        create: [
          { speakerId: sara.id, role: 'instructor', sortOrder: 0 },
          { speakerId: ali.id, role: 'instructor', sortOrder: 1 },
        ],
      },
    },
  });

  const conf = await prisma.event.create({
    data: {
      ...base,
      slug: 'ai-in-power-systems-1405',
      eventType: 'conference',
      titleFa: 'همایش هوش مصنوعی در سیستم‌های قدرت',
      titleEn: 'AI in Power Systems',
      summaryFa: 'یک روز با پژوهشگرها و متخصص‌های صنعت دربارهٔ کاربرد یادگیری ماشین در پیش‌بینی بار، تشخیص خطا و شبکهٔ هوشمند؛ همراه با بخش پوستر دانشجویی.',
      descriptionFa: '<p>همایش یک‌روزه با سخنرانی، پنل و کارگاه عملی. به همهٔ شرکت‌کننده‌ها گواهی حضور داده می‌شه.</p>',
      venueFa: 'تالار امام خمینی دانشگاه تبریز',
      startsAt: at(12, 8, 30),
      endsAt: at(12, 17),
      submissionsCloseAt: at(7, 23, 59),
      capacity: 400,
      price: toman(150_000),
      memberPrice: toman(75_000),
      hasCertificate: true,
      isFeatured: true,
      eventSessions: {
        create: (
          [
            ['پذیرش و دریافت کارت', 'break', 8, 30, 9, 0],
            ['افتتاحیه و سخنرانی رئیس بخش ایران IEEE', 'talk', 9, 0, 9, 45],
            ['یادگیری عمیق برای پیش‌بینی بار شبکه', 'talk', 9, 45, 10, 30],
            ['پذیرایی و بازدید از پوسترها', 'break', 10, 30, 11, 0],
            ['تشخیص خطا در خطوط انتقال با هوش مصنوعی', 'talk', 11, 0, 11, 45],
            ['پنل: آیندهٔ شبکهٔ هوشمند در ایران', 'panel', 11, 45, 12, 45],
            ['ناهار', 'break', 12, 45, 14, 0],
            ['کارگاه عملی: مدل‌سازی بار با پایتون', 'workshop', 14, 0, 16, 0],
            ['اختتامیه و اهدای جوایز بهترین پوستر', 'ceremony', 16, 0, 17, 0],
          ] as const
        ).map(([titleFa, sessionType, h1, m1, h2, m2], i) => ({ titleFa, sessionType, startsAt: at(12, h1, m1), endsAt: at(12, h2, m2), sortOrder: i })),
      },
      eventSponsors: { create: sponsors.slice(0, 4).map((s) => ({ sponsorId: s.id, tier: s.tier })) },
    },
    include: { eventSessions: { orderBy: { sortOrder: 'asc' } } },
  });
  const ss = conf.eventSessions;
  await prisma.eventSpeaker.createMany({
    data: [
      { eventId: conf.id, speakerId: negar.id, sessionId: ss[2].id, role: 'speaker', sortOrder: 0 },
      { eventId: conf.id, speakerId: pouya.id, sessionId: ss[4].id, role: 'speaker', sortOrder: 1 },
      { eventId: conf.id, speakerId: sara.id, sessionId: ss[7].id, role: 'speaker', sortOrder: 2 },
      { eventId: conf.id, speakerId: host.id, sessionId: ss[1].id, role: 'speaker', sortOrder: 3 },
    ],
  });

  const robo = await prisma.event.create({
    data: {
      ...base,
      slug: 'robotabriz-1405',
      eventType: 'competition',
      titleFa: 'مسابقهٔ رباتیک RoboTabriz 1405 — مرحلهٔ نهایی',
      titleEn: 'RoboTabriz 1405 — Finals',
      summaryFa: 'ربات‌های امدادگر خودکار باید در زمین شبیه‌سازی‌شدهٔ زلزله، قربانی‌ها رو پیدا کنن و به نقطهٔ امن برسونن. سه روز، سه مرحله.',
      descriptionFa:
        '<h3>قوانین</h3><ul><li>ابعاد ربات حداکثر ۳۰×۳۰ سانتی‌متر</li><li>هر تیم در هر راند ۳ دقیقه فرصت داره</li><li>امتیاز: پیدا کردن هر قربانی ۱۰۰، رسیدن به نقطهٔ امن ۲۰۰</li></ul>',
      venueFa: 'سالن ورزشی شهید فهمیده',
      startsAt: at(-1, 9),
      endsAt: at(1, 18),
      registrationClosesAt: at(-10, 23, 59),
      capacity: 32,
      price: toman(500_000),
      isTeamBased: true,
      minTeamSize: 2,
      maxTeamSize: 4,
      hasCertificate: true,
      eventFormFields: {
        create: [
          { labelFa: 'سطح آشنایی با رباتیک', fieldType: 'select', options: JSON.stringify(['مبتدی', 'متوسط', 'پیشرفته']), isRequired: true, sortOrder: 0 },
          {
            labelFa: 'بردی که استفاده می‌کنید',
            fieldType: 'select',
            options: JSON.stringify(['Arduino', 'ESP32', 'STM32', 'Raspberry Pi', 'سایر']),
            isRequired: true,
            sortOrder: 1,
          },
          { labelFa: 'لینک ویدیوی معرفی ربات', fieldType: 'text', sortOrder: 2 },
          { labelFa: 'توضیح کوتاه دربارهٔ ربات', fieldType: 'textarea', sortOrder: 3 },
        ],
      },
    },
  });
  const teams = ['Volt Riders', 'Neon Ohm', 'BitBots', 'Arsham', 'Tesla Kids', 'Circuit Breakers', 'Mecha-Tabriz', 'Zanjan Robotics'];
  // every team has its second member (the event's minimum is 2: a team below it gets no score)
  const mates = [
    ['امید', 'یزدانی'],
    ['سارا', 'فرهادی'],
    ['مهدی', 'نیک‌نام'],
    ['الناز', 'شریفی'],
    ['پارسا', 'رستمی'],
    ['یاسمن', 'عباسی'],
    ['نیما', 'اکبری'],
    ['رها', 'کریمی'],
  ];
  for (const [i, name] of teams.entries()) {
    const t = await prisma.eventTeam.create({ data: { eventId: robo.id, name, leaderUserId: people[i], inviteCode: `RT${String(1000 + i * 37)}` } });
    const matePhone = `0990001${String(i + 1).padStart(4, '0')}`;
    const mate = await prisma.user.upsert({
      where: { phone: matePhone },
      update: {},
      create: { phone: matePhone, phoneVerifiedAt: new Date(), email: `demo-team${i + 1}@example.com`, firstNameFa: mates[i][0], lastNameFa: mates[i][1] },
    });
    await prisma.eventRegistration.createMany({
      data: [
        { eventId: robo.id, userId: people[i], teamId: t.id, status: 'confirmed', amount: toman(500_000), checkinCode: `DEMO${i}TICKET` },
        { eventId: robo.id, userId: mate.id, teamId: t.id, status: 'confirmed', amount: toman(500_000), checkinCode: `DEMO${i}MATE` },
      ],
    });
    const pts = [940, 905, 880, 812, 790, 745, 700, 655][i];
    const time = [134, 151, 129, 175, 182, 200, 221, null][i];
    await prisma.competitionScore.createMany({
      data: [
        { eventId: robo.id, teamId: t.id, roundNo: 1, roundLabelFa: 'راند ۱', score: Math.round(pts * 0.55), bestTimeMs: time ? time * 1000 + 20_000 : null },
        { eventId: robo.id, teamId: t.id, roundNo: 2, roundLabelFa: 'راند ۲', score: pts - Math.round(pts * 0.55), bestTimeMs: time ? time * 1000 : null },
      ],
    });
  }

  await prisma.event.create({
    data: {
      ...base,
      slug: 'software-career-webinar',
      eventType: 'webinar',
      titleFa: 'وبینار مسیر شغلی مهندسی نرم‌افزار در صنعت',
      summaryFa: 'از اولین مصاحبه تا ارشد شدن: تجربه‌های سه مهندس نرم‌افزار شاغل در شرکت‌های ایرانی و خارجی.',
      isOnline: true,
      venueFa: 'آنلاین — لینک پس از ثبت‌نام',
      onlineLink: 'https://meet.example.com/ieee-career',
      startsAt: at(25, 18),
      endsAt: at(25, 20),
      capacity: 500,
      price: 0n,
      eventSpeakers: { create: [{ speakerId: reza.id, role: 'host' }] },
    },
  });
  await prisma.event.create({
    data: {
      ...base,
      slug: 'sofian-power-plant-visit',
      eventType: 'visit',
      titleFa: 'بازدید علمی از نیروگاه سیکل ترکیبی صوفیان',
      summaryFa: 'بازدید یک‌روزه از واحدهای گازی و بخار، اتاق کنترل و پست انتقال، با توضیح مهندسان نیروگاه. ناهار و رفت‌وبرگشت با شاخه.',
      venueFa: 'حرکت از درب اصلی دانشگاه',
      startsAt: at(32, 8),
      endsAt: at(32, 16),
      capacity: 40,
      hasWaitlist: true,
      price: toman(200_000),
      memberPrice: toman(150_000),
    },
  });
  await prisma.event.create({
    data: {
      ...base,
      slug: 'ieee-day-2026',
      eventType: 'conference',
      titleFa: 'IEEE Day 2026 — جشن روز جهانی IEEE',
      summaryFa: 'جشن سالانهٔ روز IEEE با حضور سه شاخهٔ دانشجویی شمال‌غرب کشور: نمایشگاه پروژه‌ها و پنل صنعت.',
      venueFa: 'تالار وحدت دانشگاه تبریز',
      startsAt: at(-10, 9),
      endsAt: at(-10, 14),
      capacity: 300,
      price: 0n,
      eventSponsors: { create: [{ sponsorId: sponsors[4].id, tier: 'partner' }] },
    },
  });

  // ── home page content ──
  await prisma.achievement.createMany({
    data: [
      {
        titleFa: 'مقام اول IEEE Region 8 Student Paper Contest',
        competitionName: 'IEEE Region 8 Student Paper Contest',
        rankLabelFa: 'مقام اول',
        descriptionFa: 'مقالهٔ «پایش هوشمند فرسودگی کابل‌های توزیع»',
        people: 'زهرا صادقی',
        achievedAt: at(-200),
        isFeatured: true,
        sortOrder: 0,
      },
      {
        titleFa: 'شاخهٔ برتر بخش ایران IEEE',
        competitionName: 'IEEE Iran Section Outstanding Branch',
        rankLabelFa: 'شاخهٔ برتر',
        descriptionFa: 'Outstanding Student Branch Award',
        people: 'شاخهٔ دانشجویی تبریز',
        achievedAt: at(-400),
        isFeatured: true,
        sortOrder: 1,
      },
      {
        titleFa: 'مقام دوم کشوری IEEEXtreme 19',
        competitionName: 'IEEEXtreme 19',
        rankLabelFa: 'مقام دوم کشوری',
        descriptionFa: 'تیم سه‌نفرهٔ دانشگاه تبریز در مسابقهٔ ۲۴ ساعتهٔ برنامه‌نویسی IEEE',
        people: 'امیر کاظمی، علی رضایی، مریم نوری',
        achievedAt: at(-30),
        isFeatured: true,
        sortOrder: 2,
      },
      {
        titleFa: 'مقام سوم مسابقات رباتیک خوارزمی',
        competitionName: 'مسابقات رباتیک خوارزمی',
        rankLabelFa: 'مقام سوم',
        descriptionFa: 'ربات امدادگر در لیگ دانشجویی',
        people: 'تیم Volt Riders',
        achievedAt: at(-230),
        sortOrder: 3,
      },
    ],
  });
  // the two sections every database has from migration 11
  const group = async (slug: string) => (await prisma.teamGroup.findUniqueOrThrow({ where: { slug }, select: { id: true } })).id;
  const [council, secretary] = [await group('council'), await group('secretary')];
  const bios: Record<string, string> = {
    'علی رضایی':
      'دانشجوی کارشناسی ارشد مهندسی برق، گرایش مخابرات. از سال اول عضو شاخه بوده و دو دوره مسئول برگزاری مسابقات رباتیک. پروژهٔ کارشناسی‌اش یه گیرندهٔ نرم‌افزاری رادیو بود و حالا روی آنتن‌های آرایه‌ای کار می‌کنه. اگه سؤالی دربارهٔ مسابقه‌ها یا همکاری با شاخه داری، بهش پیام بده.',
    'مریم نوری': 'دانشجوی مهندسی کامپیوتر؛ کارگاه‌های پایتون و یادگیری ماشین شاخه رو راه انداخته.',
    'حسین مرادی': 'زیرساخت و سایت شاخه با اونه. اگه چیزی کار نمی‌کنه، احتمالاً خبر داره.',
  };
  await prisma.teamMember.createMany({
    data: [
      ['علی رضایی', 'رئیس شاخه'],
      ['مریم نوری', 'نایب‌رئیس'],
      ['امیر کاظمی', 'دبیر آموزش'],
      ['زهرا صادقی', 'دبیر رسانه و نشریه'],
      ['حسین مرادی', 'دبیر فنی'],
    ].map(([fullNameFa, positionFa], i) => ({ fullNameFa, positionFa, bioFa: bios[fullNameFa] ?? null, groupId: council, sortOrder: i })),
  });
  await prisma.teamMember.createMany({
    data: [
      ['علیرضا نظری', 'دبیر آموزش'],
      ['نرگس جعفری', 'دبیر روابط عمومی'],
      ['محمد حسینی', 'دبیر مالی'],
      ['سارا اکبری', 'دبیر رویدادها'],
      ['پارسا قاسمی', 'دبیر وب‌سایت'],
      ['نیلوفر کریمی', 'دبیر نشریه'],
    ].map(([fullNameFa, positionFa], i) => ({ fullNameFa, positionFa, groupId: secretary, sortOrder: i })),
  });
  await prisma.banner.create({
    data: {
      kind: 'deadline',
      tagFa: 'فراخوان · همایش AI در سیستم‌های قدرت',
      titleFa: 'پوسترت رو توی همایش نشون بده',
      bodyFa: 'خلاصهٔ کارت رو بفرست؛ ۱۰ پوستر برتر توی همایش نمایش داده می‌شن و جایزه می‌گیرن.',
      buttonLabelFa: 'ارسال خلاصه',
      linkUrl: `/events/${conf.slug}#call`,
      secondaryLabelFa: 'جزئیات همایش',
      secondaryUrl: `/events/${conf.slug}`,
      countdownTo: at(7, 23, 59),
      countdownLabelFa: 'تا پایان مهلت ارسال',
      showFrom: at(-3),
      showUntil: at(8),
      createdBy: admin.id,
    },
  });

  // news
  const news = await prisma.postCategory.create({ data: { postType: 'news', slug: 'news', nameFa: 'خبرنامه' } });
  const notice = await prisma.postCategory.create({ data: { postType: 'news', slug: 'notice', nameFa: 'اطلاعیه' } });
  const event = await prisma.postCategory.create({ data: { postType: 'news', slug: 'event-news', nameFa: 'رویداد' } });
  const body = (summary: string) =>
    `<p>${summary}</p><h2>چی گذشت؟</h2><p>برنامه با معرفی شاخه شروع شد و بعد هر تیم چند دقیقه وقت داشت پروژه‌اش رو نشون بده. سؤال‌های حاضرها بیشتر از اونی بود که فکرش رو می‌کردیم.</p><blockquote>هدف ما این بود که دانشجوهای سه شهر همدیگه رو بشناسن و پروژه‌هاشون رو کنار هم ببینن.</blockquote><p>عکس‌ها و فایل ارائه‌ها به‌زودی توی همین صفحه قرار می‌گیره.</p>`;
  const post = (slug: string, titleFa: string, summaryFa: string, categoryId: bigint, daysAgo: number, isFeatured = false, postType: 'news' | 'blog' = 'news') =>
    prisma.post.create({
      data: {
        postType,
        slug,
        titleFa,
        summaryFa,
        bodyFa: body(summaryFa),
        categoryId,
        authorId: admin.id,
        status: 'published',
        publishedAt: at(-daysAgo),
        isFeatured,
        readingMinutes: 3,
      },
    });
  await post(
    'ieee-day-2026-report',
    'جشن روز جهانی IEEE با حضور ۳۰۰ دانشجو برگزار شد',
    'امسال برای اولین بار سه شاخهٔ دانشجویی شمال‌غرب کشور در کنار هم رویداد IEEE Day رو برگزار کردن؛ از نمایشگاه پروژه‌ها تا پنل صنعت.',
    event.id,
    9,
    true,
  );
  await post('council-5-results', 'نتایج نهایی انتخابات شورای مرکزی دوره پنجم اعلام شد', 'پنج عضو شورای مرکزی دورهٔ پنجم با رأی اعضای شاخه انتخاب شدن.', news.id, 15);
  await post('voltage-12-released', 'شمارهٔ ۱۲ نشریهٔ «ولتاژ» منتشر شد', 'پرونده‌ی این شماره: ویژه‌نامهٔ انرژی‌های تجدیدپذیر.', news.id, 38);
  await post(
    'committee-call-1405',
    'فراخوان جذب دبیر برای کمیته‌های آموزش و رسانه',
    'اگه دوست داری توی برگزاری رویدادها و تولید محتوا کمک کنی، فرم همکاری رو پر کن.',
    notice.id,
    49,
  );
  // members' blog
  const exp = await prisma.postCategory.create({ data: { postType: 'blog', slug: 'experience', nameFa: 'تجربه' } });
  const guide = await prisma.postCategory.create({ data: { postType: 'blog', slug: 'guide', nameFa: 'راهنما' } });
  await post(
    'why-try-fpga',
    'چرا همه باید یه بار FPGA رو امتحان کنن',
    'از اولین LED چشمک‌زن تا یه پردازندهٔ کوچیک؛ چیزهایی که کار با FPGA دربارهٔ سخت‌افزار یادم داد.',
    exp.id,
    6,
    false,
    'blog',
  );
  await post('internship-diary', 'تجربهٔ کارآموزی من در یک شرکت تراشه', 'سه ماه تابستون توی تیم تأیید طراحی؛ چی انتظار داشتم و چی واقعاً یاد گرفتم.', exp.id, 20, false, 'blog');
  await post(
    'choosing-a-specialization',
    'راهنمای انتخاب گرایش برای ورودی‌های برق',
    'قدرت، کنترل، الکترونیک یا مخابرات؟ چند سؤال که قبل از انتخاب از خودت بپرس.',
    guide.id,
    33,
    false,
    'blog',
  );

  // magazine + podcast
  const mag = await prisma.publication.create({
    data: { slug: 'voltage', pubType: 'magazine', nameFa: 'ولتاژ', nameEn: 'Voltage', descriptionFa: 'نشریهٔ علمی شاخهٔ دانشجویی IEEE دانشگاه تبریز', sortOrder: 0 },
  });
  await prisma.publicationIssue.create({
    data: {
      publicationId: mag.id,
      issueNumber: 12,
      slug: 'voltage-12',
      titleFa: 'ویژه‌نامهٔ انرژی‌های تجدیدپذیر',
      descriptionFa: 'از پنل خورشیدی روی پشت‌بوم تا شبکه‌های هوشمند: یازده مقاله از دانشجوها و اساتید.',
      pdfUrl: 'https://example.com/voltage-12.pdf',
      pageCount: 64,
      status: 'published',
      publishedAt: at(-38),
    },
  });
  for (const [n, titleFa, days] of [
    [11, 'هوش مصنوعی روی لبه', 130],
    [10, 'نیمه‌هادی‌ها در ایران', 220],
    [9, 'شبکه‌های هوشمند', 310],
    [8, 'رباتیک دانشجویی', 400],
  ] as const)
    await prisma.publicationIssue.create({
      data: {
        publicationId: mag.id,
        issueNumber: n,
        slug: `voltage-${n}`,
        titleFa,
        descriptionFa: `پروندهٔ شمارهٔ ${n}: ${titleFa}؛ مقاله‌ها، گفت‌وگوها و معرفی پروژه‌های دانشجویی.`,
        pdfUrl: `https://example.com/voltage-${n}.pdf`,
        pageCount: 48,
        status: 'published',
        publishedAt: at(-days),
      },
    });
  const pod = await prisma.publication.create({
    data: { slug: 'jaryan', pubType: 'podcast', nameFa: 'جریان', nameEn: 'Jaryan', descriptionFa: 'پادکست شاخه: گفت‌وگو با مهندس‌ها دربارهٔ مسیر شغلی', sortOrder: 1 },
  });
  await prisma.podcastEpisode.create({
    data: {
      publicationId: pod.id,
      episodeNumber: 7,
      slug: 'jaryan-7',
      titleFa: 'از کلاس درس تا اولین شغل در صنعت نیمه‌هادی',
      descriptionFa: 'مهمان این قسمت از مسیرش از کارشناسی برق تا کار در یه شرکت طراحی تراشه می‌گه.',
      audioUrl: 'https://example.com/jaryan-7.mp3',
      durationSeconds: 2895,
      guests: 'مهندس بهاره زمانی',
      status: 'published',
      publishedAt: at(-12),
    },
  });
  for (const [n, titleFa, guests, min, days, isSpecial] of [
    [6, 'مهندسی در جنگ‌های باستان', 'گفت‌وگوی جمعی', 58, 40, true],
    [5, 'استارتاپ سخت‌افزاری؛ ممکنه؟', 'مهندس بهزاد فرهادی', 39, 70, false],
    [4, 'زندگی یک دانشجوی دکتری قدرت', 'دکتر نگار امینی', 42, 100, false],
  ] as const)
    await prisma.podcastEpisode.create({
      data: {
        publicationId: pod.id,
        episodeNumber: n,
        isSpecial,
        slug: `jaryan-${n}`,
        titleFa,
        descriptionFa: `قسمت ${n} پادکست جریان با ${guests}.`,
        audioUrl: `https://example.com/jaryan-${n}.mp3`,
        durationSeconds: min * 60,
        guests,
        status: 'published',
        publishedAt: at(-days),
      },
    });

  // courses (cards and texts; lessons and videos are added from the admin panel)
  const COURSE_TEXT: Record<string, { summary: string; outcomes: string[]; prereq: string }> = {
    'python-for-electrical-engineers': {
      summary: 'پایتون رو از صفر و با مثال‌های واقعی رشتهٔ برق یاد بگیر؛ از تحلیل سیگنال تا خوندن داده از میکروکنترلر.',
      outcomes: ['مبانی کامل پایتون', 'کار با NumPy و SciPy', 'رسم نمودار حرفه‌ای', 'تحلیل سیگنال', 'ارتباط سریال با میکرو', 'یک پروژهٔ واقعی'],
      prereq: 'پیش‌نیازی لازم نیست؛ فقط یه لپ‌تاپ.',
    },
    'digital-circuits-fpga-vhdl': {
      summary: 'از گیت‌های منطقی تا پیاده‌سازی یه پردازندهٔ ساده روی FPGA، قدم‌به‌قدم با VHDL.',
      outcomes: ['طراحی ترکیبی و ترتیبی', 'نوشتن و شبیه‌سازی VHDL', 'ماشین حالت', 'کار با بردهای Xilinx', 'تست‌بنچ', 'پروژهٔ پردازندهٔ ۸ بیتی'],
      prereq: 'درس مدار منطقی.',
    },
    'esp32-iot': {
      summary: 'با ESP32 دستگاه‌های متصل به اینترنت بساز؛ وای‌فای، سنسورها، MQTT و داشبورد.',
      outcomes: ['برنامه‌نویسی ESP32', 'خوندن سنسورها', 'وای‌فای و MQTT', 'ذخیرهٔ داده در سرور', 'داشبورد ساده', 'مصرف کم انرژی'],
      prereq: 'آشنایی مقدماتی با C.',
    },
  };
  for (const [i, [slug, titleFa, level, price, listPrice, memberPrice, inst]] of (
    [
      ['python-for-electrical-engineers', 'برنامه‌نویسی پایتون برای مهندسین برق', 'beginner', 890_000, 1_200_000, null, sara.id],
      ['digital-circuits-fpga-vhdl', 'مدارهای دیجیتال و FPGA با VHDL', 'intermediate', 1_150_000, 1_400_000, null, reza.id],
      ['esp32-iot', 'میکروکنترلر ESP32 و اینترنت اشیا', 'beginner', 650_000, null, 0, nima.id],
    ] as const
  ).entries()) {
    await prisma.course.create({
      data: {
        slug,
        titleFa,
        level,
        contentLang: 'fa',
        price: toman(price),
        listPrice: listPrice ? toman(listPrice) : null,
        memberPrice: memberPrice === null ? null : toman(memberPrice),
        hasCertificate: true,
        status: 'published',
        publishedAt: at(-60 + i),
        sortOrder: i,
        createdBy: admin.id,
        summaryFa: COURSE_TEXT[slug].summary,
        descriptionFa: `<p>${COURSE_TEXT[slug].summary}</p><p>هر جلسه یه ویدیوی کوتاهه با یه تمرین؛ فایل‌های تمرین زیر هر درس هست. آخر دوره یه آزمون چندگزینه‌ای داری و با نمرهٔ قبولی گواهی با کد استعلام می‌گیری.</p>`,
        outcomesFa: COURSE_TEXT[slug].outcomes.join('\n'),
        prerequisitesFa: COURSE_TEXT[slug].prereq,
        courseInstructors: { create: [{ speakerId: inst }] },
      },
    });
  }

  // election: voting open now
  await prisma.election.create({
    data: {
      slug: 'council-6',
      titleFa: 'انتخابات شورای مرکزی دورهٔ ششم',
      termNumber: 6,
      seats: 5,
      maxChoices: 5,
      membersOnly: true,
      candidacyOpensAt: at(-20),
      candidacyClosesAt: at(-6),
      votingStartsAt: at(-1),
      votingEndsAt: at(2, 18),
      status: 'voting',
      descriptionFa: 'اعضای تأییدشدهٔ شاخه می‌تونن به ۵ نفر از نامزدها رأی بدن. رأی‌ها کاملاً مخفیه.',
      electionCandidates: {
        create: [
          ['امیر کاظمی', 'مهندسی برق', 1401, 'برگزاری کارگاه‌های عملی هر ماه و راه‌اندازی آزمایشگاه باز برای اعضا.'],
          ['مریم نوری', 'مهندسی کامپیوتر', 1402, 'نشریه و پادکست منظم‌تر، و دعوت از فارغ‌التحصیل‌ها برای جلسه‌های مسیر شغلی.'],
          ['حسین مرادی', 'مهندسی برق', 1401, 'تیم‌های مسابقه برای IEEEXtreme و رباتیک از اول ترم.'],
          ['سارا اکبری', 'مهندسی پزشکی', 1402, 'همکاری با شاخه‌های دانشگاه‌های دیگهٔ شمال‌غرب.'],
          ['پارسا قاسمی', 'مهندسی کامپیوتر', 1403, 'سایت و اپ شاخه، و آرشیو ویدیوی همهٔ کارگاه‌ها.'],
          ['نرگس جعفری', 'مهندسی برق', 1402, 'جذب حامی برای رایگان کردن رویدادهای بیشتر.'],
          ['علیرضا نظری', 'مهندسی مکاترونیک', 1403, 'کمیتهٔ ورودی‌ها: راهنمایی سال اولی‌ها از روز اول.'],
        ].map(([fullNameFa, major, entryYear, statementFa], i) => ({
          fullNameFa: fullNameFa as string,
          major: major as string,
          entryYear: entryYear as number,
          statementFa: statementFa as string,
          status: 'approved',
          sortOrder: i,
        })),
      },
    },
  });

  // site settings read by the home page and the footer
  const settings: [string, string][] = [
    ['site.founded_year', '1388'],
    ['site.email', 'ieee@tabrizu.ac.ir'],
    ['site.telegram', 'https://t.me/ieee_tabriz'],
    ['site.instagram', 'https://instagram.com/ieee.tabriz'],
    ['site.address', 'دانشکدهٔ مهندسی برق و کامپیوتر، بلوار ۲۹ بهمن، تبریز'],
    ['home.stat_members', '800'],
    ['site.office_hours', 'شنبه تا چهارشنبه، ۱۰ تا ۱۴'],
  ];
  for (const [settingKey, valueFa] of settings) await prisma.siteSetting.upsert({ where: { settingKey }, create: { settingKey, valueFa, updatedBy: admin.id }, update: {} });

  await addEnglish(prisma); // English text for the /en landing
  console.log(
    'Demo content added: 6 events, 3 courses, 4 news posts, 3 blog posts, 5 magazine issues + 4 podcast episodes, council + secretaries, achievements, banner, an election with 7 candidates.',
  );
  console.log(`Try: /events/${kicad.slug}, /events/${conf.slug}, /events/${robo.slug}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
