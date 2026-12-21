/**
 * The first frequently asked questions of the about, courses and events pages (`npm run db:content`). Every answer
 * says what the site and its policies (/terms, /refunds) already say; the panel («صفحه‌های سایت» → «سؤال‌های پرتکرار») is where
 * they're edited afterwards. A page gets these only while it has no questions at all, so nothing an admin wrote or
 * removed comes back; a question still in an earlier wording (FAQS_EARLIER, FAQS_FORMAL_1) is brought up to the current one.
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
      q: 'انجمن IEEE دانشگاه تبریز چیست؟',
      a: 'ما انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز (زیرمجموعهٔ بخش ایران IEEE) هستیم. رویداد، کارگاه، مسابقه و دوره برگزار می‌کنیم و نشریهٔ علمی خود را منتشر می‌کنیم.',
      qEn: 'What is IEEE University of Tabriz?',
      aEn: 'We are both an IEEE Student Branch (part of the IEEE Iran Section) and the student scientific association of the University of Tabriz. We run events, workshops, competitions and courses, and publish our own magazine.',
    },
    {
      q: 'آیا عضویت فقط برای دانشجویان دانشگاه تبریز است؟',
      a: 'خیر. عضویت برای تمامی دانشجویان علاقه‌مند، از هر دانشگاهی، آزاد است.',
      qEn: 'Is membership only for University of Tabriz students?',
      aEn: 'No. Membership is open to every interested student, from any university.',
    },
    {
      q: 'چگونه عضو انجمن شوم؟',
      a: 'ابتدا در سایت ثبت‌نام کنید؛ ساخت حساب رایگان است. سپس از پنل کاربری درخواست عضویت دهید. درخواست شما پس از بررسی و تأیید شورای انجمن و پرداخت یک‌بارهٔ حق عضویت، فعال می‌شود.',
      qEn: 'How do I become a member?',
      aEn: 'Sign up on the site first; creating an account is free. Then apply for membership from your account. Your application becomes active once the branch council has reviewed and approved it and the one-time membership fee is paid. The sign-up and membership pages are in Persian.',
    },
    {
      q: 'حق عضویت چقدر است و صرف چه می‌شود؟',
      a: 'میزان مبلغ پس از بررسی توسط انجمن در صفحهٔ عضویت اعلام می‌شود. بخش اصلی آن صرف تهیهٔ کارت عضویت RFID می‌شود و درصدی از آن، که در همان صفحه اعلام می‌شود، به امور خیریه اهدا می‌شود.',
      qEn: 'How much is the membership fee and what is it for?',
      aEn: 'The amount is set by the branch after review and announced on the membership page. Most of it pays for the RFID membership card, and a share, stated on the same page, goes to charity.',
    },
    {
      q: 'عضویت در انجمن چه مزایایی دارد؟',
      a: 'عضو تأییدشده کارت عضویت دریافت می‌کند و در دوره‌ها و رویدادهایی که تخفیف اعضا دارند، از تخفیف ویژهٔ اعضا بهره‌مند می‌شود.',
      qEn: 'What do members get?',
      aEn: 'Approved members receive a membership card and pay the member price for courses and events that have one.',
    },
    {
      q: 'چگونه اصالت یک گواهی را بررسی کنم؟',
      a: 'هر گواهی یک کد یکتا دارد. کد را در صفحهٔ «استعلام گواهی» سایت وارد کنید تا نام، عنوان رویداد یا دوره و تاریخ نمایش داده شود. گواهی باطل‌شده نیز در همان صفحه با عنوان «باطل‌شده» نمایش داده می‌شود.',
      qEn: 'How can I check that a certificate is genuine?',
      aEn: 'Every certificate has a unique code. Enter it on the “Verify a certificate” page: the name, the event or course and the date are shown. A revoked certificate is shown there as revoked.',
    },
  ],
  courses: [
    {
      q: 'دوره‌ها را کجا و چگونه ببینم؟ آیا امکان دانلود آن‌ها وجود دارد؟',
      a: 'ویدیوها تنها در همین سایت و با حساب کاربری خودتان پخش می‌شوند و قابل دانلود نیستند. خرید دوره به معنای اجازهٔ تماشای شخصی است؛ بازنشر یا استفادهٔ چند نفر از یک حساب ممنوع است.',
      qEn: 'Where and how do I watch the courses? Can I download them?',
      aEn: "The videos play only on this site, with your own account, and can't be downloaded. Buying a course gives you permission to watch it personally; republishing it or several people using one account is not allowed.",
    },
    {
      q: 'روی چند دستگاه می‌توانم دوره را ببینم؟',
      a: 'با هر دستگاهی می‌توانید وارد شوید، اما هر حساب در هر لحظه تنها روی یک دستگاه یا زبانه ویدیو پخش می‌کند. با آغاز پخش روی دستگاه دیگر، پخش قبلی متوقف می‌شود.',
      qEn: 'On how many devices can I watch a course?',
      aEn: 'You can sign in on any device, but each account plays video on only one device or tab at a time. Starting playback on another device stops the first.',
    },
    {
      q: 'آیا گواهی پایان دوره صادر می‌شود؟',
      a: 'دوره‌هایی که گواهی دارند (در صفحهٔ دوره مشخص شده است)، پس از مشاهدهٔ همهٔ درس‌ها و قبولی در آزمون پایانی (در صورتی که دوره آزمون داشته باشد) گواهی دارای کد استعلام صادر می‌کنند.',
      qEn: 'Do courses come with a certificate?',
      aEn: 'Courses that have one (it says so on the course page) issue a certificate with a verification code once you have watched every lesson and passed the final exam, if the course has one.',
    },
    {
      q: 'آیا اعضای انجمن تخفیف دارند؟',
      a: 'بله. دوره‌هایی که تخفیف اعضا دارند، برای اعضای تأییدشدهٔ انجمن با تخفیف ویژهٔ اعضا عرضه می‌شوند. کد تخفیف را نیز، در صورت داشتن، هنگام پرداخت وارد کنید.',
      qEn: 'Do branch members get a discount?',
      aEn: 'Yes. Courses with a member price are sold at that price to approved members. If you have a discount code, you enter it when you pay.',
    },
    {
      q: 'آیا می‌توانم وجه دوره را پس بگیرم؟',
      a: 'وجه دوره‌ای که پیش از انتشار خریداری کرده‌اید، تا روز انتشار با دکمهٔ «درخواست بازپرداخت کامل» در صفحهٔ دوره به‌طور کامل بازگردانده می‌شود. برای دورهٔ منتشرشده، تا ۷ روز کاری پس از خرید، اگر کمتر از ۲۰٪ درس‌ها (به‌جز پیش‌نمایش‌های رایگان) را دیده باشید، کل مبلغ بازگردانده می‌شود؛ در غیر این صورت از فرم تماس با موضوع «پرداخت و بازگشت وجه» درخواست دهید تا بررسی شود. با بازگشت وجه، دسترسی به دوره بسته و گواهی آن باطل می‌شود. جزئیات در صفحهٔ «بازگشت وجه» آمده است.',
      qEn: 'Can I get my money back for a course?',
      aEn: 'A course bought before it was published can be fully refunded until it is published, with the button on its page. For a published course, within 7 working days of buying it, the full amount is refunded if you have watched less than 20% of its lessons (not counting the free previews); otherwise, send a request through the contact form and it is reviewed. A refund closes your access to the course and revokes its certificate. The details are in the refund policy.',
    },
    {
      q: 'پرداخت ناموفق بود اما مبلغ از حسابم کسر شد؛ چه کنم؟',
      a: 'پرداخت‌ها از طریق درگاه زرین‌پال انجام می‌شود و در این حالت مبلغ به انجمن نرسیده است؛ بانک حداکثر تا ۷۲ ساعت آن را بازمی‌گرداند.',
      qEn: 'My payment failed but the money left my account. What should I do?',
      aEn: 'Payments go through the Zarinpal gateway. In this case the money never reached us, and your bank returns it within 72 hours.',
    },
  ],
  events: [
    {
      q: 'چگونه در یک رویداد ثبت‌نام کنم؟',
      a: 'وارد حساب کاربری خود شوید و از صفحهٔ همان رویداد ثبت‌نام کنید. هزینهٔ رویدادهای پولی از طریق درگاه زرین‌پال پرداخت می‌شود و اعضای انجمن، در صورتی که رویداد تخفیف اعضا داشته باشد، با تخفیف ویژهٔ اعضا ثبت‌نام می‌کنند.',
      qEn: 'How do I register for an event?',
      aEn: "Sign in and register on the event's own page. Paid events are paid through the Zarinpal gateway, and branch members register at the member price if the event has one. Registration is in Persian.",
    },
    {
      q: 'پس از ثبت‌نام، برای ورود به رویداد چه چیزی لازم است؟',
      a: 'بلیت و کد QR هر ثبت‌نام در پنل کاربری، بخش «رویدادهای من» قرار دارد و در روز رویداد هنگام ورود اسکن می‌شود.',
      qEn: 'What do I need to get in after registering?',
      aEn: "Each registration's ticket and QR code are in your account under “My events”, and they are scanned at the door on the day.",
    },
    {
      q: 'ظرفیت تکمیل شده است؛ آیا راه دیگری وجود دارد؟',
      a: 'اگر رویداد فهرست انتظار داشته باشد، می‌توانید در آن ثبت‌نام کنید. با خالی شدن ظرفیت، افراد فهرست انتظار به ترتیب ثبت‌نام می‌شوند و پیامک دریافت می‌کنند.',
      qEn: 'The event is full. Is there still a way in?',
      aEn: 'If the event has a waiting list, you can join it. When a place frees up, people on the list are registered in order and get a text message.',
    },
    {
      q: 'آیا می‌توانم ثبت‌نام خود را لغو کنم؟',
      a: 'ثبت‌نام رایگان را تا پیش از آغاز رویداد از بخش «رویدادهای من» لغو کنید. برای ثبت‌نام پولی، تا پیش از آغاز رویداد از فرم تماس با موضوع «پرداخت و بازگشت وجه» درخواست دهید: تا ۷ روز کاری پس از پرداخت، کل مبلغ بازگردانده می‌شود و پس از آن درخواست بررسی می‌شود. جزئیات در صفحهٔ «بازگشت وجه» آمده است.',
      qEn: 'Can I cancel my registration?',
      aEn: 'Cancel a free registration from “My events” until the event starts. For a paid registration, send a request through the contact form before the event starts: within 7 working days of paying, the full amount is refunded; after that, it is reviewed. The details are in the refund policy.',
    },
    {
      q: 'آیا گواهی شرکت در رویداد صادر می‌شود؟',
      a: 'رویدادهایی که گواهی دارند (در صفحهٔ رویداد مشخص شده است)، پس از برگزاری برای افرادی که حضورشان ثبت شده، گواهی دارای کد استعلام صادر می‌کنند؛ در رویدادهای چندجلسه‌ای ممکن است حداقل درصد حضور لازم باشد.',
      qEn: 'Do events come with a certificate?',
      aEn: 'Events that have one (it says so on the event page) issue a certificate with a verification code, after the event, to everyone whose attendance was recorded; multi-session events may require a minimum attendance.',
    },
  ],
};

/**
 * Earlier wording of the questions above, as first loaded (same order). A row still holding exactly this text is
 * rewritten to the current wording on the next load; one an admin edited keeps the edit.
 */
export const FAQS_EARLIER: Record<keyof typeof FAQS, { q: string; a: string }[]> = {
  about: [
    {
      q: 'انجمن IEEE دانشگاه تبریز چیه؟',
      a: 'ما هم‌زمان شاخهٔ دانشجویی IEEE (زیرمجموعهٔ بخش ایران IEEE) و انجمن علمی دانشجویی دانشگاه تبریز هستیم. رویداد، کارگاه، مسابقه و دوره برگزار می‌کنیم و نشریهٔ خودمون رو داریم.',
    },
    { q: 'عضویت فقط برای دانشجوهای دانشگاه تبریزه؟', a: 'نه. عضویت برای همهٔ دانشجوهای علاقه‌مند، از هر دانشگاهی، بازه.' },
    {
      q: 'چطور عضو انجمن بشم؟',
      a: 'اول در سایت ثبت‌نام کن؛ ساختن حساب رایگانه. بعد از پنل کاربری درخواست عضویت بده. درخواست با بررسی کادر انجمن تأیید می‌شه و بعد از پرداخت حق عضویت یک‌باره فعال می‌شه.',
    },
    {
      q: 'حق عضویت چقدره و صرف چی می‌شه؟',
      a: 'مبلغ رو انجمن تعیین می‌کنه و در صفحهٔ عضویت اعلام می‌شه. بخش اصلیش صرف تهیهٔ کارت عضویت RFID می‌شه و درصدی از اون، که همون‌جا اعلام می‌شه، به خیریه اهدا می‌شه.',
    },
    { q: 'عضو انجمن بودن چه مزیتی داره؟', a: 'عضو تأییدشده کارت عضویت می‌گیره و از قیمت ویژهٔ اعضا در دوره‌ها و رویدادهایی که این قیمت رو دارن استفاده می‌کنه.' },
    {
      q: 'چطور درستی یه گواهی رو بررسی کنم؟',
      a: 'هر گواهی یه کد یکتا داره. کد رو توی صفحهٔ «استعلام گواهی» سایت بزن؛ نام، عنوان رویداد یا دوره و تاریخ نمایش داده می‌شه. گواهی باطل‌شده هم همون‌جا «باطل‌شده» دیده می‌شه.',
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
      a: 'دوره‌ای که پیش از انتشار خریدی، تا روز انتشار با دکمهٔ «درخواست بازپرداخت کامل» در صفحهٔ دوره کامل پس گرفته می‌شه. برای دورهٔ منتشرشده، تا ۷ روز کاری بعد از خرید، اگه کمتر از ۲۰٪ درس‌ها (جز پیش‌نمایش‌های رایگان) رو دیده باشی، کل مبلغ برمی‌گرده؛ وگرنه از فرم تماس با موضوع «پرداخت و بازگشت وجه» درخواست بده تا بررسی بشه. با بازگشت وجه، دسترسی به دوره بسته و گواهی اون باطل می‌شه. جزئیات در صفحهٔ «بازگشت وجه» هست.',
    },
    {
      q: 'پرداخت ناموفق بود ولی پول از حسابم کم شد؛ چیکار کنم؟',
      a: 'پرداخت‌ها از درگاه زرین‌پال انجام می‌شه و در این حالت پول به ما نرسیده؛ بانک حداکثر تا ۷۲ ساعت مبلغ رو برمی‌گردونه.',
    },
  ],
  events: [
    {
      q: 'چطور در یه رویداد ثبت‌نام کنم؟',
      a: 'وارد حسابت شو و از صفحهٔ همون رویداد ثبت‌نام کن. رویدادهای پولی از درگاه زرین‌پال پرداخت می‌شن و اعضای انجمن، اگه رویداد قیمت اعضا داشته باشه، با همون قیمت ثبت‌نام می‌کنن.',
    },
    { q: 'بعد از ثبت‌نام، برای ورود چی لازمه؟', a: 'بلیت و کد QR هر ثبت‌نام توی پنل کاربری، بخش «رویدادهای من» هست و روز رویداد دم در اسکن می‌شه.' },
    {
      q: 'ظرفیت پر شده؛ هنوز راهی هست؟',
      a: 'اگه رویداد فهرست انتظار داشته باشه، می‌تونی توش ثبت‌نام کنی. با خالی شدن جا، به ترتیب از فهرست انتظار ثبت‌نام می‌شن و پیامک می‌گیرن.',
    },
    {
      q: 'می‌تونم ثبت‌نامم رو لغو کنم؟',
      a: 'ثبت‌نام رایگان رو تا قبل از شروع رویداد از «رویدادهای من» لغو کن. برای ثبت‌نام پولی، تا قبل از شروع رویداد از فرم تماس با موضوع «پرداخت و بازگشت وجه» درخواست بده: تا ۷ روز کاری بعد از پرداخت کل مبلغ برمی‌گرده و بعد از اون بررسی می‌شه. جزئیات در صفحهٔ «بازگشت وجه» هست.',
    },
    {
      q: 'گواهی شرکت در رویداد می‌دید؟',
      a: 'رویدادهایی که گواهی دارن (روی صفحهٔ رویداد مشخصه)، بعد از برگزاری برای کسانی که حضورشون ثبت شده گواهی با کد استعلام صادر می‌کنن؛ در رویدادهای چندجلسه‌ای ممکنه حداقل درصد حضور لازم باشه.',
    },
  ],
};

/**
 * The wording of the first formal pass (later changed at the branch's request); same order as FAQS, a gap where the
 * question kept its wording. A row still holding it, in Persian or in English, gets the current wording.
 */
export const FAQS_FORMAL_1: Partial<Record<keyof typeof FAQS, ({ q: string; a: string; qEn?: string; aEn?: string } | undefined)[]>> = {
  about: [
    undefined,
    undefined,
    {
      q: 'چگونه عضو انجمن شوم؟',
      a: 'ابتدا در سایت ثبت‌نام کنید؛ ساخت حساب رایگان است. سپس از پنل کاربری درخواست عضویت دهید. درخواست پس از بررسی کادر انجمن تأیید و پس از پرداخت یک‌بارهٔ حق عضویت فعال می‌شود.',
      qEn: 'How do I become a member?',
      aEn: 'Sign up on the site first; creating an account is free. Then apply for membership from your account. The branch reviews and approves the application, and it becomes active once the one-time membership fee is paid. The sign-up and membership pages are in Persian.',
    },
    {
      q: 'حق عضویت چقدر است و صرف چه می‌شود؟',
      a: 'مبلغ را انجمن تعیین می‌کند و در صفحهٔ عضویت اعلام می‌شود. بخش اصلی آن صرف تهیهٔ کارت عضویت RFID می‌شود و درصدی از آن، که در همان صفحه اعلام می‌شود، به امور خیریه اهدا می‌شود.',
      qEn: 'How much is the membership fee and what is it for?',
      aEn: 'The branch sets the amount and shows it on the membership page. Most of it pays for the RFID membership card, and a share, stated on the same page, goes to charity.',
    },
  ],
};
