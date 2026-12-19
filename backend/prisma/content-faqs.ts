/**
 * The first frequently asked questions of the about, courses and events pages (`npm run db:content`). Every answer
 * says what the site and its terms (/terms) already say; the panel («صفحه‌های سایت» → «سؤال‌های پرتکرار») is where
 * they're edited afterwards. A page gets these only while it has no questions at all, so nothing an admin wrote or
 * removed comes back.
 */
export interface FaqItem {
  q: string;
  a: string;
  /** English, for the /en pages (a question is shown there only with both) */
  qEn?: string;
  aEn?: string;
}

export const FAQS: Record<'about' | 'courses' | 'events', FaqItem[]> = {
  about: [
    {
      q: 'انجمن IEEE دانشگاه تبریز چیه؟',
      a: 'ما هم‌زمان شاخهٔ دانشجویی IEEE (زیرمجموعهٔ بخش ایران IEEE) و انجمن علمی دانشجویی دانشگاه تبریز هستیم. رویداد، کارگاه، مسابقه و دوره برگزار می‌کنیم و نشریهٔ خودمون رو داریم.',
      qEn: 'What is IEEE University of Tabriz?',
      aEn: 'We are both an IEEE Student Branch (part of the IEEE Iran Section) and the student scientific association of the University of Tabriz. We run events, workshops, competitions and courses, and publish our own magazine.',
    },
    {
      q: 'عضویت فقط برای دانشجوهای دانشگاه تبریزه؟',
      a: 'نه. عضویت برای همهٔ دانشجوهای علاقه‌مند، از هر دانشگاهی، بازه.',
      qEn: 'Is membership only for University of Tabriz students?',
      aEn: 'No. Membership is open to every interested student, from any university.',
    },
    {
      q: 'چطور عضو انجمن بشم؟',
      a: 'اول در سایت ثبت‌نام کن؛ ساختن حساب رایگانه. بعد از پنل کاربری درخواست عضویت بده. درخواست با بررسی کادر انجمن تأیید می‌شه و بعد از پرداخت حق عضویت یک‌باره فعال می‌شه.',
      qEn: 'How do I become a member?',
      aEn: 'Sign up on the site first; creating an account is free. Then apply for membership from your account. The branch reviews and approves the application, and it becomes active once the one-time membership fee is paid. The sign-up and membership pages are in Persian.',
    },
    {
      q: 'حق عضویت چقدره و صرف چی می‌شه؟',
      a: 'مبلغ رو انجمن تعیین می‌کنه و در صفحهٔ عضویت اعلام می‌شه. بخش اصلیش صرف تهیهٔ کارت عضویت RFID می‌شه و درصدی از اون، که همون‌جا اعلام می‌شه، به خیریه اهدا می‌شه.',
      qEn: 'How much is the membership fee and what is it for?',
      aEn: 'The branch sets the amount and shows it on the membership page. Most of it pays for the RFID membership card, and a share, stated on the same page, goes to charity.',
    },
    {
      q: 'عضو انجمن بودن چه مزیتی داره؟',
      a: 'عضو تأییدشده کارت عضویت می‌گیره و از قیمت ویژهٔ اعضا در دوره‌ها و رویدادهایی که این قیمت رو دارن استفاده می‌کنه.',
      qEn: 'What do members get?',
      aEn: 'Approved members receive a membership card and pay the member price for courses and events that have one.',
    },
    {
      q: 'چطور درستی یه گواهی رو بررسی کنم؟',
      a: 'هر گواهی یه کد یکتا داره. کد رو توی صفحهٔ «استعلام گواهی» سایت بزن؛ نام، عنوان رویداد یا دوره و تاریخ نمایش داده می‌شه. گواهی باطل‌شده هم همون‌جا «باطل‌شده» دیده می‌شه.',
      qEn: 'How can I check that a certificate is genuine?',
      aEn: 'Every certificate has a unique code. Enter it on the “Verify a certificate” page: the name, the event or course and the date are shown. A revoked certificate is shown there as revoked.',
    },
  ],
  courses: [
    {
      q: 'دوره‌ها رو کجا و چطور می‌بینم؟ می‌شه دانلودشون کرد؟',
      a: 'ویدیوها فقط روی همین سایت و با حساب خودت پخش می‌شن و دانلود نمی‌شن. خرید دوره یعنی اجازهٔ تماشای شخصی؛ بازنشر یا استفادهٔ چند نفر از یک حساب ممنوعه.',
    },
    {
      q: 'روی چند دستگاه می‌تونم دوره رو ببینم؟',
      a: 'با هر دستگاهی می‌تونی وارد بشی، ولی هر حساب در هر لحظه فقط روی یک دستگاه یا تب ویدیو پخش می‌کنه. با شروع پخش روی دستگاه دیگه، پخش قبلی متوقف می‌شه.',
    },
    {
      q: 'گواهی پایان دوره می‌دید؟',
      a: 'دوره‌هایی که گواهی دارن (روی صفحهٔ دوره مشخصه)، بعد از دیدن همهٔ درس‌ها و قبولی در آزمون پایانی (اگه دوره آزمون داشته باشه) گواهی با کد استعلام صادر می‌کنن.',
    },
    {
      q: 'اعضای انجمن تخفیف دارن؟',
      a: 'بله. دوره‌هایی که قیمت اعضا دارن، برای اعضای تأییدشدهٔ انجمن با همون قیمت فروخته می‌شن. کد تخفیف هم، اگه داشته باشی، موقع پرداخت وارد می‌شه.',
    },
    {
      q: 'می‌تونم پول دوره رو پس بگیرم؟',
      a: 'از فرم تماس با موضوع «پرداخت و بازگشت وجه» درخواست بده. شورای انجمن بررسی می‌کنه و در صورت تأیید، مبلغ به همون کارت برمی‌گرده. با بازگشت وجه، دسترسی به دوره و گواهی اون بسته و باطل می‌شه.',
    },
    {
      q: 'پرداخت ناموفق بود ولی پول از حسابم کم شد؛ چیکار کنم؟',
      a: 'پرداخت‌ها از درگاه زرین‌پال انجام می‌شه و در این حالت بانک حداکثر تا ۷۲ ساعت مبلغ رو برمی‌گردونه.',
    },
  ],
  events: [
    {
      q: 'چطور در یه رویداد ثبت‌نام کنم؟',
      a: 'وارد حسابت شو و از صفحهٔ همون رویداد ثبت‌نام کن. رویدادهای پولی از درگاه زرین‌پال پرداخت می‌شن و اعضای انجمن، اگه رویداد قیمت اعضا داشته باشه، با همون قیمت ثبت‌نام می‌کنن.',
    },
    {
      q: 'بعد از ثبت‌نام، برای ورود چی لازمه؟',
      a: 'بلیت و کد QR هر ثبت‌نام توی پنل کاربری، بخش «رویدادهای من» هست و روز رویداد دم در اسکن می‌شه.',
    },
    {
      q: 'ظرفیت پر شده؛ هنوز راهی هست؟',
      a: 'اگه رویداد فهرست انتظار داشته باشه، می‌تونی توش ثبت‌نام کنی. با خالی شدن جا، به ترتیب از فهرست انتظار ثبت‌نام می‌شن و پیامک می‌گیرن.',
    },
    {
      q: 'می‌تونم ثبت‌نامم رو لغو کنم؟',
      a: 'ثبت‌نام رایگان رو تا قبل از شروع رویداد از «رویدادهای من» لغو کن. برای بازگشت وجه ثبت‌نام پولی، از فرم تماس با موضوع «پرداخت و بازگشت وجه» درخواست بده تا شورای انجمن بررسی کنه.',
    },
    {
      q: 'گواهی شرکت در رویداد می‌دید؟',
      a: 'رویدادهایی که گواهی دارن (روی صفحهٔ رویداد مشخصه)، بعد از برگزاری برای کسانی که حضورشون ثبت شده گواهی با کد استعلام صادر می‌کنن؛ در رویدادهای چندجلسه‌ای ممکنه حداقل درصد حضور لازم باشه.',
    },
  ],
};
