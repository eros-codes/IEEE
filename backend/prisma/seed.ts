/**
 * Reference data + first super admin. Safe to run again (everything is upsert / skip-if-exists).
 * Roles, permissions and certificate settings come from migration 00_init itself.
 * Faculties, majors and dormitories below are a starting point — edit them in the admin panel.
 */
import 'dotenv/config';
import { pgAdapter } from '../src/prisma/adapter';
import { PrismaClient } from '../src/generated/prisma/client';

const prisma = new PrismaClient({ adapter: pgAdapter(process.env.DATABASE_URL!) });

// province → its capital first, then a few large cities
const PROVINCES: [string, string, string[]][] = [
  [
    'آذربایجان شرقی',
    'East Azerbaijan',
    [
      'تبریز',
      'مراغه',
      'مرند',
      'میانه',
      'اهر',
      'بناب',
      'سراب',
      'شبستر',
      'آذرشهر',
      'عجب‌شیر',
      'هشترود',
      'جلفا',
      'اسکو',
      'ملکان',
      'هریس',
      'بستان‌آباد',
      'کلیبر',
      'ورزقان',
      'چاراویماق',
      'خداآفرین',
    ],
  ],
  ['آذربایجان غربی', 'West Azerbaijan', ['ارومیه', 'خوی', 'مهاباد', 'میاندوآب', 'بوکان', 'سلماس', 'نقده', 'ماکو', 'پیرانشهر', 'سردشت']],
  ['اردبیل', 'Ardabil', ['اردبیل', 'پارس‌آباد', 'مشگین‌شهر', 'خلخال', 'گرمی', 'بیله‌سوار']],
  ['اصفهان', 'Isfahan', ['اصفهان', 'کاشان', 'خمینی‌شهر', 'نجف‌آباد', 'شاهین‌شهر']],
  ['البرز', 'Alborz', ['کرج', 'فردیس', 'نظرآباد', 'هشتگرد']],
  ['ایلام', 'Ilam', ['ایلام', 'دهلران', 'ایوان']],
  ['بوشهر', 'Bushehr', ['بوشهر', 'برازجان', 'گناوه']],
  ['تهران', 'Tehran', ['تهران', 'اسلامشهر', 'شهریار', 'ورامین', 'قدس', 'پاکدشت', 'ری']],
  ['چهارمحال و بختیاری', 'Chaharmahal and Bakhtiari', ['شهرکرد', 'بروجن', 'فارسان']],
  ['خراسان جنوبی', 'South Khorasan', ['بیرجند', 'قائن', 'طبس']],
  ['خراسان رضوی', 'Razavi Khorasan', ['مشهد', 'نیشابور', 'سبزوار', 'تربت حیدریه', 'قوچان']],
  ['خراسان شمالی', 'North Khorasan', ['بجنورد', 'شیروان', 'اسفراین']],
  ['خوزستان', 'Khuzestan', ['اهواز', 'دزفول', 'آبادان', 'خرمشهر', 'بهبهان', 'ماهشهر']],
  ['زنجان', 'Zanjan', ['زنجان', 'ابهر', 'خرمدره']],
  ['سمنان', 'Semnan', ['سمنان', 'شاهرود', 'دامغان', 'گرمسار']],
  ['سیستان و بلوچستان', 'Sistan and Baluchestan', ['زاهدان', 'زابل', 'چابهار', 'ایرانشهر']],
  ['فارس', 'Fars', ['شیراز', 'مرودشت', 'جهرم', 'فسا', 'کازرون']],
  ['قزوین', 'Qazvin', ['قزوین', 'تاکستان', 'الوند']],
  ['قم', 'Qom', ['قم']],
  ['کردستان', 'Kurdistan', ['سنندج', 'سقز', 'مریوان', 'بانه']],
  ['کرمان', 'Kerman', ['کرمان', 'سیرجان', 'رفسنجان', 'جیرفت', 'بم']],
  ['کرمانشاه', 'Kermanshah', ['کرمانشاه', 'اسلام‌آباد غرب', 'کنگاور']],
  ['کهگیلویه و بویراحمد', 'Kohgiluyeh and Boyer-Ahmad', ['یاسوج', 'دوگنبدان', 'دهدشت']],
  ['گلستان', 'Golestan', ['گرگان', 'گنبد کاووس', 'علی‌آباد کتول']],
  ['گیلان', 'Gilan', ['رشت', 'انزلی', 'لاهیجان', 'لنگرود', 'آستارا']],
  ['لرستان', 'Lorestan', ['خرم‌آباد', 'بروجرد', 'دورود', 'الیگودرز']],
  ['مازندران', 'Mazandaran', ['ساری', 'بابل', 'آمل', 'قائم‌شهر', 'بابلسر']],
  ['مرکزی', 'Markazi', ['اراک', 'ساوه', 'خمین']],
  ['هرمزگان', 'Hormozgan', ['بندرعباس', 'قشم', 'کیش', 'میناب']],
  ['همدان', 'Hamadan', ['همدان', 'ملایر', 'نهاوند']],
  ['یزد', 'Yazd', ['یزد', 'میبد', 'اردکان']],
];

// faculty → majors offered (University of Tabriz; edit in the admin panel)
const FACULTIES: [string, string, string[]][] = [
  [
    'دانشکده مهندسی برق و کامپیوتر',
    'Faculty of Electrical and Computer Engineering',
    ['مهندسی برق', 'مهندسی کامپیوتر', 'مهندسی پزشکی', 'مهندسی مکاترونیک', 'مهندسی فناوری اطلاعات'],
  ],
  ['دانشکده مهندسی مکانیک', 'Faculty of Mechanical Engineering', ['مهندسی مکانیک', 'مهندسی مکاترونیک']],
  ['دانشکده مهندسی شیمی و نفت', 'Faculty of Chemical and Petroleum Engineering', ['مهندسی شیمی', 'مهندسی نفت']],
  ['دانشکده مهندسی عمران', 'Faculty of Civil Engineering', ['مهندسی عمران']],
  ['دانشکده علوم ریاضی', 'Faculty of Mathematical Sciences', ['ریاضیات و کاربردها', 'علوم کامپیوتر', 'آمار']],
  ['دانشکده فیزیک', 'Faculty of Physics', ['فیزیک']],
  ['دانشکده شیمی', 'Faculty of Chemistry', ['شیمی']],
];
const SPECIALIZATIONS: Record<string, string[]> = {
  'مهندسی برق': ['بدون گرایش', 'الکترونیک', 'مخابرات', 'قدرت', 'کنترل'],
  'مهندسی کامپیوتر': ['بدون گرایش', 'نرم‌افزار', 'سخت‌افزار', 'هوش مصنوعی', 'شبکه‌های کامپیوتری', 'معماری سیستم‌های کامپیوتری'],
  'مهندسی پزشکی': ['بدون گرایش', 'بیوالکتریک', 'بیومکانیک', 'بیومواد'],
};
const DORMITORIES = ['فجر', 'ولیعصر', 'شهدا', 'علامه امینی', 'پردیس'];
const LINKS: [string, string, string, string][] = [
  ['سایت دانشگاه تبریز', 'University of Tabriz', 'https://tabrizu.ac.ir', 'university'],
  ['دانشکده برق و کامپیوتر', 'Faculty of ECE', 'https://ece.tabrizu.ac.ir', 'university'],
  ['IEEE.org', 'IEEE.org', 'https://www.ieee.org', 'ieee'],
  ['IEEE Iran Section', 'IEEE Iran Section', 'https://www.ieee.org.ir', 'ieee'],
];

async function main() {
  for (const [i, [fa, en, cities]] of PROVINCES.entries()) {
    const p = await prisma.province.upsert({ where: { nameFa: fa }, create: { nameFa: fa, nameEn: en, sortOrder: fa === 'آذربایجان شرقی' ? 0 : i + 1 }, update: {} });
    await prisma.city.createMany({ data: cities.map((c) => ({ provinceId: p.id, nameFa: c })), skipDuplicates: true });
  }
  const allMajors = [...new Set(FACULTIES.flatMap((f) => f[2]).concat(['مهندسی صنایع', 'مهندسی مواد', 'مهندسی هوافضا', 'مهندسی انرژی']))];
  for (const m of allMajors) await prisma.major.upsert({ where: { nameFa: m }, create: { nameFa: m }, update: {} });
  for (const [i, [fa, en, majors]] of FACULTIES.entries()) {
    const f = await prisma.faculty.upsert({ where: { nameFa: fa }, create: { nameFa: fa, nameEn: en, sortOrder: i }, update: {} });
    const ids = await prisma.major.findMany({ where: { nameFa: { in: majors } }, select: { id: true } });
    await prisma.facultyMajor.createMany({ data: ids.map((m) => ({ facultyId: f.id, majorId: m.id })), skipDuplicates: true });
  }
  for (const [major, specs] of Object.entries(SPECIALIZATIONS)) {
    const m = await prisma.major.findUniqueOrThrow({ where: { nameFa: major } });
    await prisma.specialization.createMany({ data: specs.map((s, i) => ({ majorId: m.id, nameFa: s, sortOrder: i })), skipDuplicates: true });
  }
  for (const [i, d] of DORMITORIES.entries()) await prisma.dormitory.upsert({ where: { nameFa: d }, create: { nameFa: d, sortOrder: i }, update: {} });
  if ((await prisma.usefulLink.count()) === 0) {
    await prisma.usefulLink.createMany({ data: LINKS.map(([titleFa, titleEn, url, linkGroup], i) => ({ titleFa, titleEn, url, linkGroup, sortOrder: i })) });
  }

  const phone = process.env.SEED_SUPER_ADMIN_PHONE;
  if (phone) {
    const email = process.env.SEED_SUPER_ADMIN_EMAIL ?? `admin+${phone}@ieee-tabriz.local`;
    const user = await prisma.user.upsert({ where: { phone }, create: { phone, email, firstNameFa: 'مدیر', lastNameFa: 'سایت' }, update: {} });
    const role = await prisma.role.findUniqueOrThrow({ where: { roleKey: 'super_admin' } });
    await prisma.userRole.upsert({ where: { userId_roleId: { userId: user.id, roleId: role.id } }, create: { userId: user.id, roleId: role.id }, update: {} });
    console.log(`super admin: ${phone} (log in with an SMS code, then fix the name in the profile)`);
  }
  console.log('seed done');
}

main()
  .catch((e: unknown) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
