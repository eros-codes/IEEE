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

/** English names, for cities (by Persian name), majors, specialisations and dormitories: filled in only where empty. */
const CITY_EN: Record<string, string> = {
  تبریز: 'Tabriz',
  مراغه: 'Maragheh',
  مرند: 'Marand',
  میانه: 'Mianeh',
  اهر: 'Ahar',
  بناب: 'Bonab',
  سراب: 'Sarab',
  شبستر: 'Shabestar',
  آذرشهر: 'Azarshahr',
  عجب‌شیر: 'Ajab Shir',
  هشترود: 'Hashtrud',
  جلفا: 'Jolfa',
  اسکو: 'Osku',
  ملکان: 'Malekan',
  هریس: 'Heris',
  بستان‌آباد: 'Bostanabad',
  کلیبر: 'Kaleybar',
  ورزقان: 'Varzaqan',
  چاراویماق: 'Charuymaq',
  خداآفرین: 'Khoda Afarin',
  ارومیه: 'Urmia',
  خوی: 'Khoy',
  مهاباد: 'Mahabad',
  میاندوآب: 'Miandoab',
  بوکان: 'Bukan',
  سلماس: 'Salmas',
  نقده: 'Naqadeh',
  ماکو: 'Maku',
  پیرانشهر: 'Piranshahr',
  سردشت: 'Sardasht',
  اردبیل: 'Ardabil',
  پارس‌آباد: 'Parsabad',
  مشگین‌شهر: 'Meshginshahr',
  خلخال: 'Khalkhal',
  گرمی: 'Germi',
  بیله‌سوار: 'Bileh Savar',
  اصفهان: 'Isfahan',
  کاشان: 'Kashan',
  خمینی‌شهر: 'Khomeyni Shahr',
  نجف‌آباد: 'Najafabad',
  شاهین‌شهر: 'Shahin Shahr',
  کرج: 'Karaj',
  فردیس: 'Fardis',
  نظرآباد: 'Nazarabad',
  هشتگرد: 'Hashtgerd',
  ایلام: 'Ilam',
  دهلران: 'Dehloran',
  ایوان: 'Eyvan',
  بوشهر: 'Bushehr',
  برازجان: 'Borazjan',
  گناوه: 'Genaveh',
  تهران: 'Tehran',
  اسلامشهر: 'Eslamshahr',
  شهریار: 'Shahriar',
  ورامین: 'Varamin',
  قدس: 'Qods',
  پاکدشت: 'Pakdasht',
  ری: 'Rey',
  شهرکرد: 'Shahrekord',
  بروجن: 'Borujen',
  فارسان: 'Farsan',
  بیرجند: 'Birjand',
  قائن: 'Qaen',
  طبس: 'Tabas',
  مشهد: 'Mashhad',
  نیشابور: 'Neyshabur',
  سبزوار: 'Sabzevar',
  'تربت حیدریه': 'Torbat-e Heydarieh',
  قوچان: 'Quchan',
  بجنورد: 'Bojnurd',
  شیروان: 'Shirvan',
  اسفراین: 'Esfarayen',
  اهواز: 'Ahvaz',
  دزفول: 'Dezful',
  آبادان: 'Abadan',
  خرمشهر: 'Khorramshahr',
  بهبهان: 'Behbahan',
  ماهشهر: 'Mahshahr',
  زنجان: 'Zanjan',
  ابهر: 'Abhar',
  خرمدره: 'Khorramdarreh',
  سمنان: 'Semnan',
  شاهرود: 'Shahrud',
  دامغان: 'Damghan',
  گرمسار: 'Garmsar',
  زاهدان: 'Zahedan',
  زابل: 'Zabol',
  چابهار: 'Chabahar',
  ایرانشهر: 'Iranshahr',
  شیراز: 'Shiraz',
  مرودشت: 'Marvdasht',
  جهرم: 'Jahrom',
  فسا: 'Fasa',
  کازرون: 'Kazerun',
  قزوین: 'Qazvin',
  تاکستان: 'Takestan',
  الوند: 'Alvand',
  قم: 'Qom',
  سنندج: 'Sanandaj',
  سقز: 'Saqqez',
  مریوان: 'Marivan',
  بانه: 'Baneh',
  کرمان: 'Kerman',
  سیرجان: 'Sirjan',
  رفسنجان: 'Rafsanjan',
  جیرفت: 'Jiroft',
  بم: 'Bam',
  کرمانشاه: 'Kermanshah',
  'اسلام‌آباد غرب': 'Eslamabad-e Gharb',
  کنگاور: 'Kangavar',
  یاسوج: 'Yasuj',
  دوگنبدان: 'Dogonbadan',
  دهدشت: 'Dehdasht',
  گرگان: 'Gorgan',
  'گنبد کاووس': 'Gonbad-e Kavus',
  'علی‌آباد کتول': 'Aliabad-e Katul',
  رشت: 'Rasht',
  انزلی: 'Anzali',
  لاهیجان: 'Lahijan',
  لنگرود: 'Langarud',
  آستارا: 'Astara',
  خرم‌آباد: 'Khorramabad',
  بروجرد: 'Borujerd',
  دورود: 'Dorud',
  الیگودرز: 'Aligudarz',
  ساری: 'Sari',
  بابل: 'Babol',
  آمل: 'Amol',
  قائم‌شهر: 'Qaem Shahr',
  بابلسر: 'Babolsar',
  اراک: 'Arak',
  ساوه: 'Saveh',
  خمین: 'Khomein',
  بندرعباس: 'Bandar Abbas',
  قشم: 'Qeshm',
  کیش: 'Kish',
  میناب: 'Minab',
  همدان: 'Hamadan',
  ملایر: 'Malayer',
  نهاوند: 'Nahavand',
  یزد: 'Yazd',
  میبد: 'Meybod',
  اردکان: 'Ardakan',
};
const MAJOR_EN: Record<string, string> = {
  'مهندسی برق': 'Electrical Engineering',
  'مهندسی کامپیوتر': 'Computer Engineering',
  'مهندسی پزشکی': 'Biomedical Engineering',
  'مهندسی مکاترونیک': 'Mechatronics Engineering',
  'مهندسی فناوری اطلاعات': 'Information Technology Engineering',
  'مهندسی مکانیک': 'Mechanical Engineering',
  'مهندسی شیمی': 'Chemical Engineering',
  'مهندسی نفت': 'Petroleum Engineering',
  'مهندسی عمران': 'Civil Engineering',
  'ریاضیات و کاربردها': 'Mathematics and Applications',
  'علوم کامپیوتر': 'Computer Science',
  آمار: 'Statistics',
  فیزیک: 'Physics',
  شیمی: 'Chemistry',
  'مهندسی صنایع': 'Industrial Engineering',
  'مهندسی مواد': 'Materials Engineering',
  'مهندسی هوافضا': 'Aerospace Engineering',
  'مهندسی انرژی': 'Energy Engineering',
};
const SPECIALIZATION_EN: Record<string, string> = {
  'بدون گرایش': 'No specialisation',
  الکترونیک: 'Electronics',
  مخابرات: 'Communications',
  قدرت: 'Power',
  کنترل: 'Control',
  نرم‌افزار: 'Software',
  سخت‌افزار: 'Hardware',
  'هوش مصنوعی': 'Artificial Intelligence',
  'شبکه‌های کامپیوتری': 'Computer Networks',
  'معماری سیستم‌های کامپیوتری': 'Computer Systems Architecture',
  بیوالکتریک: 'Bioelectrics',
  بیومکانیک: 'Biomechanics',
  بیومواد: 'Biomaterials',
};
const DORMITORY_EN: Record<string, string> = { فجر: 'Fajr', ولیعصر: 'Valiasr', شهدا: 'Shohada', 'علامه امینی': 'Allameh Amini', پردیس: 'Pardis' };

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
  for (const [nameFa, nameEn] of Object.entries(CITY_EN)) await prisma.city.updateMany({ where: { nameFa, nameEn: null }, data: { nameEn } });
  for (const [nameFa, nameEn] of Object.entries(MAJOR_EN)) await prisma.major.updateMany({ where: { nameFa, nameEn: null }, data: { nameEn } });
  for (const [nameFa, nameEn] of Object.entries(SPECIALIZATION_EN)) await prisma.specialization.updateMany({ where: { nameFa, nameEn: null }, data: { nameEn } });
  for (const [nameFa, nameEn] of Object.entries(DORMITORY_EN)) await prisma.dormitory.updateMany({ where: { nameFa, nameEn: null }, data: { nameEn } });
  if ((await prisma.usefulLink.count()) === 0) {
    await prisma.usefulLink.createMany({ data: LINKS.map(([titleFa, titleEn, url, linkGroup], i) => ({ titleFa, titleEn, url, linkGroup, sortOrder: i })) });
  }

  const phone = process.env.SEED_SUPER_ADMIN_PHONE;
  if (phone) {
    const email = process.env.SEED_SUPER_ADMIN_EMAIL ?? `admin+${phone}@ieee-tabriz.local`;
    const user = await prisma.user.upsert({
      where: { phone },
      create: { phone, email, firstNameFa: 'مدیر', lastNameFa: 'سایت', firstNameEn: 'Site', lastNameEn: 'Admin' },
      update: {},
    });
    // the placeholder name, in English too, until they write their own
    await prisma.user.updateMany({
      where: { id: user.id, firstNameFa: 'مدیر', lastNameFa: 'سایت', firstNameEn: null, lastNameEn: null },
      data: { firstNameEn: 'Site', lastNameEn: 'Admin' },
    });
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
