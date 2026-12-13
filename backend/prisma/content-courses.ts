/**
 * Courses, talks and articles of 1404–1405, from the branch's posters and Telegram posts (t.me/tabriz_ieee).
 * Loaded by content.ts. The courses that were held live (their recordings exist) go in as «به‌زودی»: page and
 * syllabus on the site, «خبرم کن», and the videos are uploaded from the panel; publishing then texts everyone
 * who asked. The two in-person courses stay «به‌زودی» for good: their waiting list is the pre-registration.
 */
import type { EventItem, NewsItem, SpeakerItem } from './content';

export interface CourseItem {
  slug: string;
  titleFa: string;
  titleEn: string;
  summaryFa: string;
  summaryEn: string;
  /** HTML; run through the same sanitizer as the admin editor */
  descriptionFa: string;
  /** one item per line */
  outcomesFa?: string;
  prerequisitesFa?: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  /** toman, as on the poster (stored in rials); 0 = announced later */
  priceToman: number;
  hasCertificate: boolean;
  delivery: 'video' | 'in_person';
  cover: string;
  instructors: SpeakerItem[];
  sections: { titleFa: string; lessons: string[] }[];
}

// ─── people ──────────────────────────────────────────────────────────────────────────────────────────────────

const SHEIKH_AHMADI: SpeakerItem = {
  fullNameFa: 'دکتر سهیل شیخ احمدی',
  fullNameEn: 'Dr. Soheil Sheikh Ahmadi',
  headlineFa: 'دکترای مهندسی برق (کنترل)، مدیرعامل شرکت ویرا فناور تورال',
  bioFa:
    'دکترای مهندسی برق، گرایش کنترل. سرمربی تیم رباتیک قهرمان مسابقات جهانی روبوکاپ ۲۰۲۴ هلند، نمایندهٔ ایران در لیگ ربات‌های فوتبالیست انسان‌نما و نایب‌قهرمان مسابقات روبوکاپ آزاد ایران ۲۰۲۴. مدیرعامل شرکت ویرا فناور تورال و مربی تیم‌های رباتیک در مسابقات ملی و بین‌المللی.',
  photo: 'courses-1404/sheikh-ahmadi.jpg',
};

const NOURI_MOGHADDAM: SpeakerItem = {
  fullNameFa: 'دکتر اصلان نوری مقدم',
  fullNameEn: 'Dr. Aslan Nouri Moghaddam',
  headlineFa: 'مؤسس و نایب‌رئیس هیئت‌مدیرهٔ شرکت فناوران رستا الکترو مهام ویرا',
  bioFa:
    'برگزیدهٔ طرح‌های شهید صیاد شیرازی و شهید احمدی روشن بنیاد ملی نخبگان، مؤسس و نایب‌رئیس هیئت‌مدیرهٔ شرکت فناوران رستا الکترو مهام ویرا، با ۱۱ مقالهٔ چاپ‌شده در ژورنال‌های معتبر.',
  photo: 'courses-1404/nouri-moghaddam.jpg',
};

const MOHSENZADEH: SpeakerItem = {
  fullNameFa: 'مهندس رضا محسن‌زاده',
  fullNameEn: 'Reza Mohsenzadeh',
  headlineFa: 'متخصص اتوماسیون صنعتی، مدال افتخار مسابقات جهانی WorldSkills',
  bioFa:
    'مدال نقرهٔ کشوری مسابقات ملی مهارت در رشتهٔ مکاترونیک (۱۳۹۷)، مدال طلای کشوری مسابقات اتوماسیون صنعتی بکهوف آلمان (۱۳۹۸)، مدال طلای کشوری مسابقات ملی مهارت در رشتهٔ مکاترونیک (۱۴۰۰) و مدال افتخار مسابقات جهانی WorldSkills (۱۴۰۱). اتوماسیون بیش از ۶ دستگاه برای ایران‌خودرو و بیش از ۱۲ دستگاه برای پارس ذوب اصفهان.',
  photo: 'courses-1404/mohsenzadeh.jpg',
};

const MAHMOUDI: SpeakerItem = {
  fullNameFa: 'مهندس حسین محمودی فیل‌آبادی',
  fullNameEn: 'Hossein Mahmoudi Filabadi',
  headlineFa: 'متخصص اتوماسیون صنعتی، کارشناس برق قدرت، فعال در حوزهٔ نفت و گاز',
};

const GHOLIPOUR: SpeakerItem = {
  fullNameFa: 'مهندس آریا قلی‌پور',
  fullNameEn: 'Arya Gholipour',
  headlineFa: 'پژوهشگر و کارشناس مهندسی پزشکی',
};

const PULSE_TEAM: SpeakerItem = {
  fullNameFa: 'گروه صنعتی و آموزشی پالس',
  fullNameEn: 'Pulse Industrial & Training Group',
  headlineFa: 'آموزشگاه برق صنعتی در تبریز (pulsetvt.com)',
};

/** written once in every recorded course: when it ran live, and what's coming */
const recorded = (when: string) =>
  `<p>این دوره ${when} به‌صورت زنده برگزار شد و جلسه‌هایش ضبط شده است. نسخهٔ ویدیویی دوره به‌زودی روی همین صفحه منتشر می‌شود؛ با زدن «خبرم کن»، روز انتشار پیامک می‌گیرید.</p>`;

// ─── courses ─────────────────────────────────────────────────────────────────────────────────────────────────

export const COURSES: CourseItem[] = [
  {
    slug: 'matlab-for-electrical-engineering',
    titleFa: 'کاربرد MATLAB در مهندسی برق (مقدماتی)',
    titleEn: 'MATLAB for Electrical Engineering (Introductory)',
    summaryFa: 'از مبانی MATLAB تا Simulink، سیستم‌های کنترل و کاربردهای تخصصی قدرت، مخابرات و الکترونیک؛ پروژه‌محور و با مثال‌های مهندسی برق، با تدریس دکتر سهیل شیخ احمدی.',
    summaryEn:
      'From MATLAB basics to Simulink, control systems and applications in power, communications and electronics; project-based, with electrical engineering examples, taught by Dr. Soheil Sheikh Ahmadi.',
    descriptionFa: `
<p>در این دوره، مباحث از پایه تا پیشرفته به‌صورت پروژه‌محور آموزش داده می‌شوند تا بتوانید از MATLAB و Simulink در تحلیل، شبیه‌سازی و طراحی سیستم‌های مهندسی استفاده کنید. دوره با برنامه‌نویسی و مصورسازی شروع می‌شود، به ابزارهای مهندسی برق، Simulink و سیستم‌های کنترل می‌رسد و با پنج پروژهٔ نهایی تمام می‌شود.</p>
${recorded('در پاییز ۱۴۰۴ (۱۵ جلسه، از ۱۵ آبان) با همکاری انجمن علمی رمز دانشکدهٔ مهندسی برق و کامپیوتر')}`,
    outcomesFa: [
      'کار با محیط MATLAB، ماتریس‌ها، توابع و اعداد مختلط',
      'نوشتن Script و Function و کار با فایل‌های داده',
      'رسم نمودار و سیگنال در حوزهٔ زمان و فرکانس',
      'تحلیل سیگنال، طراحی فیلتر و حل مدار با MATLAB',
      'مدل‌سازی و شبیه‌سازی سیستم‌ها در Simulink',
      'تحلیل سیستم‌های کنترل و طراحی کنترل‌کنندهٔ PID',
    ].join('\n'),
    level: 'beginner',
    priceToman: 750_000,
    hasCertificate: true,
    delivery: 'video',
    cover: 'courses-1404/matlab.jpg',
    instructors: [SHEIKH_AHMADI],
    sections: [
      {
        titleFa: 'مبانی MATLAB و محیط کاری',
        lessons: [
          'معرفی MATLAB و اجزای اصلی محیط کاری',
          'عملیات ماتریسی و برداری',
          'متغیرها، انواع داده و مسیرها',
          'توابع ریاضی پرکاربرد در مهندسی برق',
          'کار با اعداد مختلط و رسم سیگنال‌های ساده',
        ],
      },
      {
        titleFa: 'برنامه‌نویسی در MATLAB',
        lessons: ['Script و Function', 'ساختارهای کنترلی (if، for، while، switch)', 'ورودی/خروجی داده‌ها و کار با فایل‌ها (txt، csv، excel، mat)', 'دیباگ و بهینه‌سازی کد'],
      },
      {
        titleFa: 'مصورسازی و گرافیک',
        lessons: ['رسم نمودارهای دوبعدی و سه‌بعدی', 'تنظیمات گرافیکی (title، label، legend، grid، axis)', 'رسم سیگنال‌های حوزهٔ زمان و حوزهٔ فرکانس'],
      },
      {
        titleFa: 'ابزارهای مهندسی برق در MATLAB',
        lessons: ['تحلیل سیگنال و سیستم', 'FFT، IFFT و فیلترهای Butterworth، Chebyshev و FIR/IIR', 'تحلیل و حل مدارهای خطی و غیرخطی', 'روش‌های گره و مش، محاسبهٔ توان و پاسخ گذرا'],
      },
      {
        titleFa: 'Simulink',
        lessons: ['معرفی محیط و بلوک‌ها', 'ساخت مدل، اتصال اجزا و تنظیم پارامترهای شبیه‌سازی', 'شبیه‌سازی سیستم‌های خطی و غیرخطی', 'مدل‌سازی کنترل و ساخت زیرسیستم‌ها'],
      },
      {
        titleFa: 'سیستم‌های کنترل',
        lessons: [
          'مدل‌سازی تابع تبدیل و معادلات حالت',
          'پاسخ پله و پاسخ فرکانسی',
          'مکان هندسی ریشه‌ها، Bode و Nyquist',
          'طراحی کنترل‌کنندهٔ PID',
          'شبیه‌سازی کنترل‌کننده در Simulink',
        ],
      },
      {
        titleFa: 'کاربردهای تخصصی در گرایش‌ها',
        lessons: [
          'قدرت: پخش بار، شبیه‌سازی سیستم قدرت، پایداری گذرا و Simscape Electrical',
          'مخابرات: نمونه‌برداری، مدولاسیون (AM، FM، PSK)، فیلتر دیجیتال و BER',
          'الکترونیک: شبیه‌سازی مدارهای تقویت‌کننده، فیلترهای فعال و حسگرها',
        ],
      },
      {
        titleFa: 'کاربردهای پیشرفته',
        lessons: ['طراحی رابط گرافیکی (GUI)', 'پردازش تصویر و داده', 'اتصال MATLAB به سخت‌افزار (Arduino و Raspberry Pi)', 'تولید خودکار کد با MATLAB Coder'],
      },
      {
        titleFa: 'پروژه‌های نهایی',
        lessons: [
          'طراحی کنترل‌کنندهٔ PID برای موتور DC',
          'شبیه‌سازی فیلتر دیجیتال در سیستم مخابراتی',
          'تحلیل و کنترل ولتاژ در یک شبکهٔ قدرت کوچک',
          'پردازش سیگنال ECG',
          'طراحی رابط کاربری برای مانیتورینگ داده‌ها',
        ],
      },
    ],
  },
  {
    slug: 'linkedin-workshop',
    titleFa: 'کارگاه LinkedIn: از ساخت پروفایل حرفه‌ای تا شبکه‌سازی و تولید محتوا',
    titleEn: 'LinkedIn Workshop: From a Professional Profile to Networking and Content',
    summaryFa: 'چطور در لینکدین دیده شوید، شبکهٔ حرفه‌ای بسازید و محتوای حرفه‌ای تولید کنید؛ کارگاهی چهارجلسه‌ای با تدریس مهندس آریا قلی‌پور.',
    summaryEn: 'How to get noticed on LinkedIn, build a professional network and create professional content: a four-session workshop taught by Arya Gholipour.',
    descriptionFa: `
<p>اگر دنبال فرصت‌های شغلی بهتر، رزومهٔ قوی‌تر و ارتباطات حرفه‌ای هستید، این کارگاه نقطهٔ شروع است: از ساخت یک پروفایل حرفه‌ای تا شبکه‌سازی و تولید محتوایی که شما را دیده‌شدنی می‌کند.</p>
<p>شرکت‌کنندگان دورهٔ زنده یک چک‌لیست کامل و یک تقویم محتوایی ۳۰ روزه با ایده‌های کاربردی دریافت کردند.</p>
${recorded('در آذر ۱۴۰۴ (۴ جلسه) با همکاری انجمن علمی مهندسی کامپیوتر و IT دانشگاه تبریز و انجمن علمی مهندسی برق دانشگاه خوارزمی')}`,
    outcomesFa: ['ساخت پروفایل حرفه‌ای در لینکدین', 'شبکه‌سازی هدفمند', 'تولید محتوای حرفه‌ای و برنامه‌ریزی انتشار'].join('\n'),
    level: 'beginner',
    priceToman: 249_000,
    hasCertificate: true,
    delivery: 'video',
    cover: 'courses-1404/linkedin.jpg',
    instructors: [GHOLIPOUR],
    sections: [
      {
        titleFa: 'سرفصل‌ها',
        lessons: ['ساخت پروفایل حرفه‌ای', 'شبکه‌سازی در لینکدین', 'تولید محتوای حرفه‌ای', 'تقویم محتوایی ۳۰ روزه'],
      },
    ],
  },
  {
    slug: 'raspberry-pi',
    titleFa: 'دورهٔ آموزشی برد Raspberry Pi',
    titleEn: 'Raspberry Pi Course',
    summaryFa:
      'از سخت‌افزار و لینوکس تا Python، کنترل ورودی/خروجی، سنسورها، موتورها و دوربین، و پروژه‌های IoT، رباتیک، پردازش تصویر و یادگیری ماشین؛ با تدریس دکتر سهیل شیخ احمدی.',
    summaryEn:
      'From the hardware and Linux to Python, I/O control, sensors, motors and cameras, and projects in IoT, robotics, image processing and machine learning; taught by Dr. Soheil Sheikh Ahmadi.',
    descriptionFa: `
<p>رزبری‌پای یک رایانهٔ تک‌بردی است که لینوکس اجرا می‌کند و بستر مناسبی برای پردازش داده، پردازش تصویر و اجرای الگوریتم‌های پیچیده در سیستم‌های هوشمند است. این دوره از آشنایی با سخت‌افزار و محیط لینوکس شروع می‌شود و به پروژه‌های عملی در اینترنت اشیا، رباتیک، پردازش تصویر و یادگیری ماشین می‌رسد. برای آشنایی بیشتر، <a href="/news/what-is-raspberry-pi">رزبری‌پای چیست؟</a> را بخوانید.</p>
${recorded('در زمستان ۱۴۰۴ (۱۰ جلسه، از ۱۱ دی)')}`,
    level: 'beginner',
    priceToman: 1_200_000,
    hasCertificate: true,
    delivery: 'video',
    cover: 'courses-1404/raspberry-pi.jpg',
    instructors: [SHEIKH_AHMADI],
    sections: [
      { titleFa: 'سخت‌افزار و سیستم‌عامل', lessons: ['آشنایی کامل با سخت‌افزار و بوت شدن', 'کار با محیط لینوکس، ترمینال و شبکه'] },
      {
        titleFa: 'برنامه‌نویسی و سخت‌افزار',
        lessons: ['برنامه‌نویسی با Python', 'کنترل ورودی/خروجی‌ها', 'کار با سنسورها، رله، موتور و دوربین', 'کار با ارتباطات'],
      },
      { titleFa: 'پروژه‌ها', lessons: ['اجرای پروژه‌های IoT، رباتیک، پردازش تصویر و یادگیری ماشین'] },
    ],
  },
  {
    slug: 'ads-software',
    titleFa: 'آموزش نرم‌افزار ADS',
    titleEn: 'ADS (Advanced Design System) Course',
    summaryFa: 'طراحی و شبیه‌سازی مدار با نرم‌افزار ADS، از اولین شماتیک تا طراحی شبکهٔ تطبیق و Co-Simulation؛ ۸ ساعت (مقدماتی و پیشرفته)، با تدریس دکتر اصلان نوری مقدم.',
    summaryEn:
      'Circuit design and simulation in ADS, from your first schematic to matching network design and co-simulation; 8 hours (introductory and advanced), taught by Dr. Aslan Nouri Moghaddam.',
    descriptionFa: `
<p>این دوره برای دانشجویان و علاقه‌مندان گرایش‌های قدرت و مخابرات مفید است: از رابط کاربری و اولین شماتیک تا جاروب پارامتری و بهینه‌سازی، شبیه‌سازی‌های پیشرفته، طراحی شبکهٔ تطبیق و Co-Simulation، همراه با تمرین عملی.</p>
<p>برای همراهی با دوره، نرم‌افزار ADS را روی سیستم خود نصب داشته باشید.</p>
${recorded('در تیر ۱۴۰۴ (۸ ساعت: ۴ ساعت مقدماتی و ۴ ساعت پیشرفته) با همکاری انجمن علمی مخابرات دانشگاه تبریز')}`,
    level: 'intermediate',
    priceToman: 399_000,
    hasCertificate: true,
    delivery: 'video',
    cover: 'courses-1404/ads.jpg',
    instructors: [NOURI_MOGHADDAM],
    sections: [
      {
        titleFa: 'مقدماتی',
        lessons: ['Introduction to ADS & Key Applications', 'ADS User Interface & Basic Setup', 'Creating Your First Schematic', 'Basic Circuit Simulation', 'Hands-On Exercise'],
      },
      {
        titleFa: 'پیشرفته',
        lessons: ['Parametric Sweeps & Optimization', 'Advanced Simulation Techniques', 'Matching Network Design', 'Introduction to Co-Simulation', 'Workshop Exercise'],
      },
    ],
  },
  {
    slug: 'cst-introductory',
    titleFa: 'آموزش نرم‌افزار CST (مقدماتی)',
    titleEn: 'CST Studio Suite (Introductory)',
    summaryFa: 'شبیه‌سازی الکترومغناطیسی با CST Studio Suite: روند کار، طراحی یک آنتن ساده، مش‌بندی، حل‌گرها، بهینه‌سازی و نمایش نتایج؛ ۸ ساعت، با تدریس دکتر اصلان نوری مقدم.',
    summaryEn:
      'Electromagnetic simulation in CST Studio Suite: the workflow, a simple antenna design, meshing, solvers, optimization and results; 8 hours, taught by Dr. Aslan Nouri Moghaddam.',
    descriptionFa: `
<p>بخش مقدماتی دورهٔ CST، مخصوص دانشجویان و علاقه‌مندان گرایش مخابرات: از رابط کاربری و روند پایهٔ شبیه‌سازی تا طراحی یک آنتن ساده، تنظیم مش و حل‌گر، جاروب پارامتری و نمایش نتایج. ادامهٔ این مسیر در <a href="/courses/cst-advanced">بخش پیشرفته</a> است.</p>
<p>برای همراهی با دوره، نرم‌افزار CST Studio Suite را روی سیستم خود نصب داشته باشید.</p>
${recorded('در تیر ۱۴۰۴ با همکاری انجمن علمی مخابرات دانشگاه تبریز')}`,
    prerequisitesFa: 'شناخت حداقلی از آنتن‌ها و ادوات مایکروویو',
    level: 'beginner',
    priceToman: 399_000,
    hasCertificate: true,
    delivery: 'video',
    cover: 'courses-1404/cst.jpg',
    instructors: [NOURI_MOGHADDAM],
    sections: [
      {
        titleFa: 'مقدماتی',
        lessons: [
          'Welcome & Overview of CST Studio Suite',
          'User Interface & Navigation',
          'Basic Simulation Workflow',
          'Simple Antenna Design Example',
          'Mesh Generation & Solver Settings',
          'Parameter Sweeps & Optimization',
          'Post-Processing & Results Visualization',
          'Workshop Exercise',
        ],
      },
    ],
  },
  {
    slug: 'cst-advanced',
    titleFa: 'آموزش نرم‌افزار CST (پیشرفته)',
    titleEn: 'CST Studio Suite (Advanced)',
    summaryFa: 'طراحی آنتن و آرایه‌های پیشرفته، کاربردهای 5G و موج میلی‌متری، رفع خطاهای رایج و پروژهٔ نهایی در CST Studio Suite؛ ۸ ساعت، با تدریس دکتر اصلان نوری مقدم.',
    summaryEn:
      'Advanced antenna and array design, 5G and mmWave applications, common errors and a final project in CST Studio Suite; 8 hours, taught by Dr. Aslan Nouri Moghaddam.',
    descriptionFa: `
<p>بخش پیشرفتهٔ دورهٔ CST، در ادامهٔ <a href="/courses/cst-introductory">بخش مقدماتی</a>: طراحی آنتن و آرایه، کاربردهای 5G و موج میلی‌متری، بهترین روش‌ها برای رفع خطاهای رایج و یک پروژهٔ نهایی.</p>
<p>برای همراهی با دوره، نرم‌افزار CST Studio Suite را روی سیستم خود نصب داشته باشید.</p>
${recorded('در تیر ۱۴۰۴ با همکاری انجمن علمی مخابرات دانشگاه تبریز')}`,
    prerequisitesFa: 'بخش مقدماتی دورهٔ CST، یا آشنایی با روند پایهٔ شبیه‌سازی در CST',
    level: 'advanced',
    priceToman: 399_000,
    hasCertificate: true,
    delivery: 'video',
    cover: 'courses-1404/cst.jpg',
    instructors: [NOURI_MOGHADDAM],
    sections: [
      {
        titleFa: 'پیشرفته',
        lessons: ['Advanced Antenna & Array Design', 'Workshop Exercise', '5G & mmWave Applications', 'Troubleshooting Common Errors & Best Practices', 'Final Project & Q&A'],
      },
    ],
  },
  {
    slug: 'plc-tia-portal-factory-io',
    titleFa: 'PLC مقدماتی با TIA Portal و Factory IO',
    titleEn: 'Introductory PLC with TIA Portal and Factory IO',
    summaryFa:
      'برنامه‌نویسی PLC با نرم‌افزار TIA Portal و شبیه‌سازی در محیط Factory IO: زبان‌های LAD و FBD، تایمرها، کانترها، حافظه‌ها و سیگنال‌های آنالوگ؛ ۲۰ ساعت، با تدریس مهندس رضا محسن‌زاده.',
    summaryEn: 'PLC programming in TIA Portal with simulation in Factory IO: LAD and FBD, timers, counters, memories and analog signals; 20 hours, taught by Reza Mohsenzadeh.',
    descriptionFa: `
<p>این دوره برای دانشجویان و علاقه‌مندان همهٔ گرایش‌ها مفید است: مفهوم PLC و کاربردش در صنعت، کار با نرم‌افزار TIA Portal و برنامه‌نویسی به زبان‌های Ladder و FBD، و تمرین روی خط تولیدهای شبیه‌سازی‌شده در محیط Factory IO.</p>
${recorded('در تیر ۱۴۰۴ (۲۰ ساعت) با همکاری شاخهٔ دانشجویی IEEE دانشگاه صنعتی سهند')}`,
    level: 'beginner',
    priceToman: 599_000,
    hasCertificate: true,
    delivery: 'video',
    cover: 'courses-1404/plc-mohsenzadeh.jpg',
    instructors: [MOHSENZADEH],
    sections: [
      {
        titleFa: 'سرفصل‌ها',
        lessons: [
          'آشنایی با مفهوم PLC و کاربرد آن در صنعت',
          'آشنایی با محیط نرم‌افزار TIA Portal و انواع PLCهای قابل برنامه‌نویسی با آن',
          'آشنایی با زبان‌های برنامه‌نویسی Ladder و FBD',
          'برنامه‌نویسی با زبان LAD',
          'انواع تایمرها و نحوهٔ استفاده در برنامه‌نویسی',
          'انواع کانترها و استفادهٔ آن‌ها در برنامه‌نویسی',
          'انواع حافظه‌ها در PLC و برنامه‌نویسی ترتیبی با مموری‌ها',
          'انواع سیگنال‌های ورودی و برنامه‌نویسی با سیگنال‌ها و سنسورهای آنالوگ',
        ],
      },
    ],
  },
  {
    slug: 'plc-industrial-projects',
    titleFa: 'PLC مقدماتی با پروژه‌های کاربردی در صنعت',
    titleEn: 'Introductory PLC with Industrial Projects',
    summaryFa:
      'از آشنایی با PLC و سخت‌افزار آن تا دستورات پایه و پروژه‌های کاربردی، با بررسی یک نمونهٔ واقعی از توربوکمپرسورهای گازی؛ ۶ جلسه، با تدریس مهندس حسین محمودی فیل‌آبادی.',
    summaryEn: 'From PLC basics and hardware to basic instructions and applied projects, with a real gas turbocompressor example; 6 sessions, taught by Hossein Mahmoudi Filabadi.',
    descriptionFa: `
<p>دوره‌ای کاربردی با نگاه صنعتی، با تدریس یک متخصص اتوماسیون فعال در حوزهٔ نفت و گاز: از آشنایی پایه با PLC و سخت‌افزار آن تا حافظه‌ها و دستورات پایه، طراحی پروژه‌های کاربردی، مقدمه‌ای بر مانیتورینگ و بررسی یک نمونهٔ واقعی از توربوکمپرسورهای گازی.</p>
${recorded('در مرداد ۱۴۰۵ (۶ جلسهٔ دوساعته)')}`,
    level: 'beginner',
    priceToman: 850_000,
    hasCertificate: true,
    delivery: 'video',
    cover: 'courses-1404/plc-mahmoudi.jpg',
    instructors: [MAHMOUDI],
    sections: [
      {
        titleFa: 'سرفصل‌ها',
        lessons: [
          'آشنایی پایه با PLC',
          'بررسی سخت‌افزار',
          'شروع برنامه‌نویسی PLC',
          'معرفی حافظه‌ها و دستورات پایه',
          'طراحی پروژه‌های کاربردی و مقدمه‌ای بر مانیتورینگ',
          'بررسی نمونهٔ واقعی از توربوکمپرسورهای گازی',
        ],
      },
    ],
  },
  {
    slug: 'industrial-electrical-panel-assembly',
    titleFa: 'برق صنعتی و مونتاژ تابلو (ویژهٔ بازار کار)',
    titleEn: 'Industrial Electrics and Panel Assembly (Job-Ready)',
    summaryFa:
      'دورهٔ حضوری ۲۵ جلسه‌ای در آموزشگاه پالس: مدارهای فرمان و قدرت، سیم‌کشی و مونتاژ عملی تابلو برق، راه‌اندازی موتورها، بانک خازنی و نقشه‌خوانی؛ با معرفی به آزمون فنی‌وحرفه‌ای.',
    summaryEn:
      'A 25-session in-person course at the Pulse institute: control and power circuits, wiring and hands-on panel assembly, motor starting, capacitor banks and reading drawings; with referral to the national vocational skills exam.',
    descriptionFa: `
<p>فرصتی برای یادگیری مهارت‌های کاربردی برق صنعتی، طراحی مدارهای فرمان و قدرت و مونتاژ عملی تابلو برق، با هدف ورود به بازار کار. دوره با همکاری <a href="https://pulsetvt.com/" rel="noopener">گروه صنعتی و آموزشی پالس</a> و به‌صورت حضوری در آموزشگاه پالس برگزار می‌شود.</p>
<h2>هزینه و تخفیف</h2>
<p>هزینهٔ اصلی دوره ۱۸ میلیون تومان است و معرفی‌شدگان شاخهٔ دانشجویی IEEE دانشگاه تبریز ۳۰ تا ۴۰ درصد تخفیف می‌گیرند. امکان پرداخت اقساطی وجود دارد.</p>
<h2>گواهی‌ها</h2>
<ul>
<li>معرفی به آزمون سازمان آموزش فنی‌وحرفه‌ای و دریافت گواهی آن در صورت قبولی</li>
<li>گواهی شرکت در دوره از طرف شاخهٔ دانشجویی IEEE دانشگاه تبریز</li>
</ul>
<h2>پیش‌ثبت‌نام</h2>
<p>ثبت‌نام در مرحلهٔ اول به‌صورت پیش‌ثبت‌نام و بدون پرداخت است. پس از رسیدن به حد نصاب، تاریخ شروع، روزها و ساعت کلاس‌ها با هماهنگی آموزشگاه تعیین و مراحل ثبت‌نام نهایی و پرداخت اطلاع‌رسانی می‌شود. ساعت کلاس‌ها با دانشجویان تنظیم می‌شود و در ایام امتحانات فرجه در نظر گرفته می‌شود.</p>
<p><strong>نشانی آموزشگاه:</strong> تبریز، مابین میدان ساعت و چهارراه بهشتی، بالاتر از سازمان انتقال خون، روبه‌روی بازار کبود، طبقهٔ فوقانی رستوران یاقوت.</p>
<p>برای پرسش‌ها با پشتیبانی شاخه در تلگرام (<span dir="ltr">@tabriz_ieee_admin</span>) در ارتباط باشید.</p>`,
    level: 'beginner',
    priceToman: 18_000_000,
    hasCertificate: true,
    delivery: 'in_person',
    cover: 'courses-1404/pulse.jpg',
    instructors: [PULSE_TEAM],
    sections: [
      {
        titleFa: 'بخشی از سرفصل‌ها',
        lessons: [
          'آشنایی با تجهیزات و قطعات تابلو برق',
          'طراحی مدارهای فرمان و قدرت',
          'سیم‌کشی و مونتاژ عملی تابلو برق',
          'راه‌اندازی موتورهای الکتریکی و مدارهای ستاره‌مثلث',
          'کار با تایمرها، رله‌ها، سنسورها و کنترلرهای صنعتی',
          'تابلوهای بانک خازنی و اصلاح ضریب توان',
          'نقشه‌خوانی و استانداردهای اجرای تابلو برق',
          'اجرای پروژه‌های کاربردی',
        ],
      },
    ],
  },
  {
    slug: 'robotics-micropython',
    titleFa: 'دورهٔ پروژه‌محور رباتیک',
    titleEn: 'Project-Based Robotics Course',
    summaryFa:
      'برنامه‌نویسی MicroPython، یک پروژهٔ عملی رباتیک و یک پروژهٔ اینترنت اشیا؛ حضوری در پارک علم و فناوری دانشگاه تبریز، ویژهٔ ورودی‌های ۱۴۰۴ و ۱۴۰۵ مهندسی برق و کامپیوتر، با تدریس دکتر سهیل شیخ احمدی.',
    summaryEn:
      'MicroPython programming, a hands-on robotics project and an IoT project; in person at the University of Tabriz Science and Technology Park, for 2025 and 2026 entrants in electrical and computer engineering, taught by Dr. Soheil Sheikh Ahmadi.',
    descriptionFa: `
<p>از دنیای برنامه‌نویسی تا ساخت ربات‌های هوشمند: این دوره را شرکت ویرا فناور تورال تبریز با همراهی شاخهٔ دانشجویی IEEE دانشگاه تبریز برگزار می‌کند. دوره پروژه‌محور است و با برنامه‌نویسی MicroPython شروع می‌شود و به یک پروژهٔ رباتیک و یک پروژهٔ اینترنت اشیا می‌رسد.</p>
<p><strong>ویژهٔ:</strong> دانشجویان ورودی ۱۴۰۴ و ۱۴۰۵ رشته‌های مهندسی برق و مهندسی کامپیوتر.</p>
<p><strong>محل برگزاری:</strong> پارک علم و فناوری دانشگاه تبریز (شرکت ویرا فناور تورال تبریز).</p>
<p>زمان شروع و هزینهٔ دوره به‌زودی اعلام می‌شود؛ با پیش‌ثبت‌نام، از آن باخبر می‌شوید.</p>`,
    level: 'beginner',
    priceToman: 0,
    hasCertificate: false,
    delivery: 'in_person',
    cover: 'courses-1404/robotics.jpg',
    instructors: [SHEIKH_AHMADI],
    sections: [{ titleFa: 'سرفصل‌ها', lessons: ['برنامه‌نویسی به زبان MicroPython', 'اجرای پروژهٔ عملی رباتیک', 'اجرای پروژهٔ اینترنت اشیا (IoT)'] }],
  },
];

// ─── talks ───────────────────────────────────────────────────────────────────────────────────────────────────

const KHODAPANAH = 'سالن دکتر خداپناه، دانشکدهٔ مهندسی برق و کامپیوتر دانشگاه تبریز';
const KHODAPANAH_EN = 'Khodapanah Hall, Faculty of Electrical and Computer Engineering, University of Tabriz';
const YASHAM = 'سالن یاشام، دانشکدهٔ مهندسی برق و کامپیوتر دانشگاه تبریز';
const YASHAM_EN = 'Yasham Hall, Faculty of Electrical and Computer Engineering, University of Tabriz';

export const TALKS: EventItem[] = [
  {
    slug: 'resilient-cooling',
    eventType: 'conference',
    titleFa: 'سخنرانی تخصصی سرمایش تاب‌آور (Resilient Cooling)',
    titleEn: 'Talk: Resilient Cooling',
    summaryFa:
      'سخنرانی دکتر رامین رهیف، دانش‌آموختهٔ دکترای مهندسی معماری از دانشگاه لیژ بلژیک، دربارهٔ سرمایش تاب‌آور، آسایش حرارتی، عملکرد سیستم‌های HVAC و طراحی در برابر تغییرات اقلیمی.',
    summaryEn:
      'A talk by Dr. Ramin Rahif, PhD in architectural engineering from the University of Liège, on resilient cooling, thermal comfort, HVAC performance and design in the face of climate change.',
    descriptionFa: `
<p>اگر به آیندهٔ سیستم‌های سرمایشی، بهینه‌سازی مصرف انرژی، طراحی سیستم‌های HVAC و راهکارهای نوین مقابله با تغییرات اقلیمی علاقه‌مند هستید، این سخنرانی برای شماست. در این برنامه مفاهیم سرمایش تاب‌آور، تحلیل آسایش حرارتی، ارزیابی عملکرد سیستم‌های HVAC و رویکردهای نوین طراحی بررسی می‌شود.</p>
<h2>دربارهٔ سخنران</h2>
<p>دکتر رامین رهیف دکترای مهندسی معماری را از دانشگاه لیژ بلژیک گرفته است. پژوهش دکترای او دربارهٔ اثرات تغییرات اقلیمی بر خانه‌های کم‌مصرف بود: آسایش حرارتی و ریسک گرمایش بیش از حد، عملکرد سیستم‌های HVAC، مصرف انرژی و انتشار گازهای گلخانه‌ای. کارشناسی ارشد مهندسی مکانیک را در دانشگاه ساپینزای رم گذراند و پایان‌نامه‌اش شبیه‌سازی CFD عملکرد تهویهٔ پارکینگ در سناریوهای آتش‌سوزی بود. کارشناسی مهندسی مکانیک را از دانشگاه تبریز دارد.</p>
<p>او اکنون در شرکت Würth BeLux (آنتورپ) به‌عنوان Technical Key Account Manager در زمینهٔ پشتیبانی فنی، طراحی و بررسی راهکارهای اجرایی برای تجهیزات HVAC، انکرها و اتصالات فعالیت می‌کند.</p>
<p>حضور برای همهٔ دانشجویان آزاد و رایگان بود.</p>`,
    // moved from Khodapanah Hall a few days before (channel post 1097); the first version of this file had the old one
    venueFa: YASHAM,
    venueEn: YASHAM_EN,
    wrong: { venueFa: KHODAPANAH, venueEn: KHODAPANAH_EN },
    cover: 'talks-1404/resilient-cooling.jpg',
    registrationRequired: false,
    // Monday 1 Dey 1404 at 12:00; the end time isn't on the poster
    sessions: [{ titleFa: 'سرمایش تاب‌آور', startsAt: '2025-12-22T12:00:00', endsAt: '2025-12-22T13:30:00' }],
    speakers: [
      {
        fullNameFa: 'دکتر رامین رهیف',
        fullNameEn: 'Dr. Ramin Rahif',
        headlineFa: 'دکترای مهندسی معماری از دانشگاه لیژ بلژیک، Technical Key Account Manager در Würth BeLux',
        photo: 'talks-1404/rahif.jpg',
        session: 0,
      },
    ],
  },
  {
    slug: 'pharma-automation',
    eventType: 'conference',
    titleFa: 'سمینار اتوماسیون در صنایع داروسازی',
    titleEn: 'Seminar: Automation in the Pharmaceutical Industry',
    summaryFa:
      'سمینار دکتر علیرضا قاسملو، مدیر بخش ماشین‌آلات، برق و اتوماسیون صنعتی شرکت داروسازی دانا، دربارهٔ کاربردهای اتوماسیون در خطوط تولید دارو و نقش مهندسی برق و ابزار دقیق در هوشمندسازی آن‌ها.',
    summaryEn:
      'A seminar by Dr. Alireza Ghasemlou, head of machinery, electrical and industrial automation at Dana Pharmaceutical Co., on automation in drug production lines and the role of electrical engineering and instrumentation in making them smart.',
    descriptionFa: `
<p>با پیشرفت فناوری‌های صنعتی، اتوماسیون به یکی از ارکان اصلی صنایع داروسازی تبدیل شده است. استفاده از سیستم‌های کنترل هوشمند، تجهیزات خودکار و فناوری‌های نوین در خطوط تولید دارو، نقش مهمی در افزایش دقت و کیفیت محصولات، بهینه‌سازی فرآیندهای تولید و کاهش خطاهای انسانی دارد.</p>
<p>در این سمینار کاربردهای اتوماسیون در صنایع داروسازی، سیستم‌های کنترل و نظارت بر فرآیندهای تولید، فناوری‌های نوین و نقش مهندسی برق و ابزار دقیق در هوشمندسازی و ارتقای خطوط تولید دارو بررسی شد.</p>
<p>حضور برای همهٔ دانشجویان آزاد و رایگان بود و برنامه با پذیرایی همراه بود.</p>`,
    venueFa: KHODAPANAH,
    venueEn: KHODAPANAH_EN,
    cover: 'talks-1404/pharma-automation.jpg',
    registrationRequired: false,
    // Sunday 15 Azar 1405 at 12:00; the end time isn't on the poster
    sessions: [{ titleFa: 'اتوماسیون در صنایع داروسازی', startsAt: '2026-12-06T12:00:00', endsAt: '2026-12-06T13:30:00' }],
    speakers: [
      {
        fullNameFa: 'دکتر علیرضا قاسملو',
        fullNameEn: 'Dr. Alireza Ghasemlou',
        headlineFa: 'مدیر بخش ماشین‌آلات، برق و اتوماسیون صنعتی شرکت داروسازی دانا',
        photo: 'talks-1404/ghasemlou.jpg',
        session: 0,
      },
    ],
  },
];

// ─── posts ────────────────────────────────────────────────────────────────────────────────────────────────

const AWARDS_ALBUM = 'ieee-iran-section-awards-1405';

export const POSTS: NewsItem[] = [
  {
    postType: 'blog',
    slug: 'what-is-raspberry-pi',
    titleFa: 'رزبری‌پای چیست و چرا در مهندسی این‌قدر مهم شده است؟',
    titleEn: 'What is the Raspberry Pi, and why does it matter in engineering?',
    summaryFa:
      'رزبری‌پای یک رایانهٔ تک‌بردی است که لینوکس اجرا می‌کند. چه تفاوتی با بردهای میکروکنترلری مثل Arduino و ESP32 دارد و چرا به یکی از ابزارهای کلیدی مهندسان تبدیل شده است؟',
    summaryEn:
      'The Raspberry Pi is a single-board computer that runs Linux. How does it differ from microcontroller boards such as the Arduino and ESP32, and why has it become a key tool for engineers?',
    bodyFa: `
<p>رزبری‌پای یک رایانهٔ تک‌بردی (<span dir="ltr" lang="en">Single Board Computer</span>) است که به‌عنوان یک پلتفرم مهندسی قدرتمند برای توسعه و پیاده‌سازی سیستم‌های هوشمند شناخته می‌شود. برخلاف بسیاری از بردهای کنترلی، این برد قابلیت اجرای سیستم‌عامل‌های مبتنی بر لینوکس را دارد و امکان پردازش هم‌زمان، مدیریت حافظه و ارتباطات شبکه را فراهم می‌کند؛ ویژگی‌هایی که آن را به سطح یک سیستم محاسباتی واقعی نزدیک می‌کند.</p>
<h2>تفاوت با Arduino و ESP32</h2>
<p>در مقایسه با بردهای میکروکنترلری مانند Arduino که عمدتاً برای کنترل بلادرنگ و سادهٔ ورودی‌ـ‌خروجی‌ها طراحی شده‌اند، رزبری‌پای از قدرت پردازشی بالاتر، حافظهٔ بیشتر و امکانات نرم‌افزاری گسترده‌تری برخوردار است. همچنین در مقایسه با بردهایی نظیر ESP32 که تمرکز آن‌ها بر ارتباطات بی‌سیم و مصرف انرژی پایین است، رزبری‌پای بستر مناسب‌تری برای پردازش داده‌های حجیم، پردازش تصویر و اجرای الگوریتم‌های پیچیده فراهم می‌کند.</p>
<h2>کاربردها</h2>
<p>رزبری‌پای در حوزه‌هایی مانند رباتیک پیشرفته (کنترل و تصمیم‌گیری سطح بالا)، بینایی ماشین، هوش مصنوعی و یادگیری ماشین، اینترنت اشیا، اتوماسیون و مانیتورینگ صنعتی، سیستم‌های نهفتهٔ هوشمند و تحقیقات دانشگاهی نقش مهمی ایفا می‌کند. این برد به‌طور گسترده برای نمونه‌سازی سریع (<span dir="ltr" lang="en">Rapid Prototyping</span>) و توسعهٔ اولیهٔ سیستم‌ها به کار می‌رود.</p>
<h2>چرا مهم است؟</h2>
<p>اهمیت رزبری‌پای در مهندسی، در توانایی آن برای کاهش هزینه‌های توسعه، افزایش سرعت طراحی و ایجاد پیوند مؤثر میان تئوری و کاربرد عملی است. به همین دلیل، رزبری‌پای به یکی از ابزارهای کلیدی مهندسان در مسیر توسعهٔ فناوری‌های نوین تبدیل شده است.</p>
<p>برای یادگیری عملی، <a href="/courses/raspberry-pi">دورهٔ آموزشی برد Raspberry Pi</a> شاخه را ببینید.</p>`,
    cover: 'courses-1404/raspberry-pi-article.jpg',
    // channel post 1084, between the LinkedIn workshop's eve (24 Azar) and 27 Azar 1404
    publishedAt: '2025-12-17T07:30:00',
    wrongPublishedAt: '2025-12-25T18:00:00',
    isFeatured: false,
    tags: [
      ['engineering-facts', 'دانستنی‌های مهندسی'],
      ['raspberry-pi', 'رزبری‌پای'],
    ],
  },
  {
    slug: 'resilient-cooling-talk-report',
    titleFa: 'سخنرانی تخصصی «سرمایش تاب‌آور» با ارائهٔ دکتر رامین رهیف برگزار شد',
    titleEn: 'Talk on Resilient Cooling by Dr. Ramin Rahif',
    summaryFa:
      'سخنرانی تخصصی سرمایش تاب‌آور (Resilient Cooling) با ارائهٔ دکتر رامین رهیف، دانش‌آموختهٔ دکترای دانشگاه لیژ بلژیک، دوشنبه ۱ دی ۱۴۰۴ به همت شاخهٔ دانشجویی IEEE دانشگاه تبریز برگزار شد؛ دربارهٔ آسایش حرارتی، سیستم‌های HVAC و طراحی در برابر تغییرات اقلیمی.',
    summaryEn:
      'The IEEE Student Branch of the University of Tabriz hosted a talk on resilient cooling by Dr. Ramin Rahif, PhD from the University of Liège, on Monday 22 December 2025: thermal comfort, HVAC systems and design in the face of climate change.',
    bodyFa: `
<p>سخنرانی تخصصی سرمایش تاب‌آور (<span dir="ltr" lang="en">Resilient Cooling</span>) با ارائهٔ دکتر رامین رهیف، دانش‌آموختهٔ دکترای مهندسی معماری از دانشگاه لیژ بلژیک، دوشنبه ۱ دی ۱۴۰۴ به همت شاخهٔ دانشجویی IEEE دانشگاه تبریز در سالن یاشام دانشکدهٔ مهندسی برق و کامپیوتر برگزار شد.</p>
<h2>موضوع‌های سخنرانی</h2>
<ul>
<li>سرمایش تاب‌آور و اهمیت آن در آیندهٔ ساختمان‌ها</li>
<li>آسایش حرارتی و ریسک گرمایش بیش از حد</li>
<li>سیستم‌های HVAC و ارزیابی عملکرد آن‌ها</li>
<li>راهکارهای نوین طراحی در مواجهه با تغییرات اقلیمی</li>
</ul>
<p>بخشی از برنامه به‌صورت تعاملی برگزار شد و حاضران در گروه‌ها دربارهٔ سناریوهای مطرح‌شده با هم فکر کردند.</p>
<h2>دیدار با اعضای شاخه</h2>
<p>میزبانی از دکتر رهیف در اتاق شاخهٔ IEEE و گفت‌وگوی دوستانه با اعضای شاخه، یکی از بخش‌های جذاب این رویداد بود.</p>
<p>شاخهٔ دانشجویی IEEE دانشگاه تبریز از همهٔ کسانی که در این برنامه همراه بودند، سپاسگزاری می‌کند. تصاویر بیشتر را در <a href="/gallery/resilient-cooling-1404">آلبوم سخنرانی سرمایش تاب‌آور</a> ببینید.</p>`,
    cover: 'resilient-cooling-1404/5-group.jpg',
    publishedAt: '2025-12-23T12:00:00',
    isFeatured: false,
    tags: [
      ['talk', 'سخنرانی'],
      ['hvac', 'HVAC'],
    ],
    relatedEvent: 'resilient-cooling',
    album: {
      slug: 'resilient-cooling-1404',
      event: 'resilient-cooling',
      titleFa: 'سخنرانی سرمایش تاب‌آور، دی ۱۴۰۴',
      takenAt: '2025-12-22',
      cover: 'resilient-cooling-1404/5-group.jpg',
      photos: [
        { file: 'resilient-cooling-1404/1-talk.jpg', captionFa: 'دکتر رامین رهیف در حال ارائه' },
        { file: 'resilient-cooling-1404/2-together.jpg', captionFa: 'بخش تعاملی سخنرانی' },
        { file: 'resilient-cooling-1404/3-hall.jpg', captionFa: 'حاضران در سالن یاشام' },
        { file: 'resilient-cooling-1404/4-audience.jpg', captionFa: 'دانشجویان حاضر در سخنرانی' },
        { file: 'resilient-cooling-1404/5-group.jpg', captionFa: 'عکس جمعی پایان برنامه' },
        { file: 'resilient-cooling-1404/6-group-wide.jpg', captionFa: 'عکس جمعی حاضران' },
        { file: 'resilient-cooling-1404/7-members.jpg', captionFa: 'دکتر رهیف در کنار اعضای شاخه' },
        { file: 'resilient-cooling-1404/8-team.jpg', captionFa: 'دکتر رهیف و تیم اجرایی شاخه' },
        { file: 'resilient-cooling-1404/9-branch-room.jpg', captionFa: 'گفت‌وگو با دکتر رهیف در اتاق شاخهٔ IEEE' },
      ],
    },
  },
  {
    slug: 'ieee-iran-section-top-branch-1405',
    titleFa: 'شاخهٔ دانشجویی IEEE دانشگاه تبریز از شاخه‌های برتر ایران شد',
    titleEn: 'University of Tabriz named one of Iran’s top IEEE student branches',
    summaryFa:
      'شاخهٔ دانشجویی IEEE دانشگاه تبریز در بیست‌وسومین نشست سالیانهٔ IEEE Iran Section و شانزدهمین مراسم اهدای جوایز بخش ایران، به‌عنوان یکی از شاخه‌های دانشجویی برتر ایران انتخاب شد و لوح شاخهٔ دانشجویی برتر را دریافت کرد.',
    summaryEn:
      'At the 23rd annual meeting of the IEEE Iran Section and its 16th awards ceremony, the IEEE Student Branch of the University of Tabriz was named one of Iran’s top student branches and received the Outstanding Student Branch award.',
    bodyFa: `
<p>با افتخار اعلام می‌کنیم که شاخهٔ دانشجویی IEEE دانشگاه تبریز در بیست‌وسومین نشست سالیانهٔ IEEE Iran Section، به‌عنوان یکی از شاخه‌های برتر ایران انتخاب شد. لوح شاخهٔ دانشجویی برتر (<span dir="ltr" lang="en">Outstanding Student Branch Award</span>) در شانزدهمین مراسم اهدای جوایز بخش ایران IEEE، چهارشنبه ۱۵ مهر ۱۴۰۵ در پژوهشگاه ارتباطات و فناوری اطلاعات، به نمایندگان شاخه اهدا شد.</p>
<p>این افتخار، تنها یک عنوان نیست، بلکه حاصل تلاش، انگیزه، همدلی و پشتکار جمعی خانوادهٔ بزرگ IEEE دانشگاه تبریز است؛ از اعضای پرتلاش و تیم اجرایی شاخه گرفته تا همهٔ دانشجویانی که با حضور، ایده‌ها و همراهی خود در برگزاری برنامه‌ها، دوره‌های آموزشی، کارگاه‌ها و فعالیت‌های علمی و دانشجویی، در ساختن این مسیر سهیم بودند.</p>
<p>این موفقیت را به همهٔ اعضای خانوادهٔ IEEE دانشگاه تبریز تبریک می‌گوییم و از استادان مشاور و تک‌تک کسانی که در این مسیر همراه و پشتیبان شاخه بودند، صمیمانه سپاسگزاریم. امیدواریم با تکیه بر این تجربه و با انرژی و انگیزهٔ بیشتر، در ادامهٔ مسیر شاهد فعالیت‌های گسترده‌تر، ایده‌های نوآورانه‌تر و دستاوردهای ارزشمندتر باشیم.</p>
<p>در همین مراسم، دکتر جعفر صبحی، عضو هیئت علمی دانشگاه تبریز، عنوان <a href="/news/jafar-sobhi-top-entrepreneur-1405">کارآفرین برتر</a> را کسب کرد.</p>`,
    cover: 'awards-1405/1-stage.jpg',
    // channel post 1160, the day after the ceremony
    publishedAt: '2026-10-08T16:45:00',
    isFeatured: true,
    tags: [['ieee-iran-section', 'IEEE بخش ایران']],
    album: {
      slug: AWARDS_ALBUM,
      titleFa: 'مراسم اهدای جوایز IEEE بخش ایران، مهر ۱۴۰۵',
      takenAt: '2026-10-07',
      cover: 'awards-1405/1-stage.jpg',
      photos: [
        { file: 'awards-1405/1-stage.jpg', captionFa: 'دریافت لوح شاخهٔ دانشجویی برتر در شانزدهمین مراسم اهدای جوایز IEEE بخش ایران' },
        { file: 'awards-1405/2-plaques.jpg', captionFa: 'نمایندگان شاخه و دکتر جعفر صبحی با لوح‌های شاخهٔ برتر و کارآفرین برتر' },
      ],
    },
    achievement: {
      titleFa: 'شاخهٔ دانشجویی برتر IEEE بخش ایران',
      titleEn: 'IEEE Iran Section: 23rd annual meeting',
      rankLabelEn: 'Outstanding Student Branch',
      descriptionEn:
        'The IEEE Student Branch of the University of Tabriz was named one of Iran’s top student branches at the 23rd annual meeting of the IEEE Iran Section and received the Outstanding Student Branch award at its 16th awards ceremony.',
      descriptionFa:
        'شاخهٔ دانشجویی IEEE دانشگاه تبریز در بیست‌وسومین نشست سالیانهٔ IEEE Iran Section به‌عنوان یکی از شاخه‌های برتر ایران انتخاب شد و لوح شاخهٔ دانشجویی برتر را در شانزدهمین مراسم اهدای جوایز بخش ایران دریافت کرد.',
      competitionName: 'بیست‌وسومین نشست سالیانهٔ IEEE Iran Section',
      rankLabelFa: 'شاخهٔ دانشجویی برتر',
      people: 'شاخهٔ دانشجویی IEEE دانشگاه تبریز',
      achievedAt: '2026-10-07',
      image: 'awards-1405/1-stage.jpg',
      isFeatured: true,
    },
  },
  {
    slug: 'jafar-sobhi-top-entrepreneur-1405',
    titleFa: 'دکتر جعفر صبحی کارآفرین برتر IEEE بخش ایران شد',
    titleEn: 'Dr. Jafar Sobhi receives the IEEE Iran Section Entrepreneurship Award',
    summaryFa:
      'دکتر جعفر صبحی، عضو هیئت علمی دانشگاه تبریز، در شانزدهمین مراسم اهدای جوایز IEEE بخش ایران عنوان کارآفرین برتر را کسب کرد. شاخهٔ دانشجویی IEEE دانشگاه تبریز این موفقیت را به ایشان تبریک می‌گوید.',
    summaryEn:
      'Dr. Jafar Sobhi, a faculty member of the University of Tabriz, received the Entrepreneurship Award at the 16th IEEE Iran Section awards ceremony. The IEEE Student Branch of the University of Tabriz congratulates him.',
    bodyFa: `
<p>شاخهٔ دانشجویی IEEE دانشگاه تبریز، کسب عنوان کارآفرین برتر در شانزدهمین مراسم اهدای جوایز IEEE بخش ایران (بیست‌وسومین نشست سالیانهٔ IEEE Iran Section) را به <a href="https://www.linkedin.com/in/jafar-sobhi-4159b4176" rel="noopener">دکتر جعفر صبحی</a>، عضو هیئت علمی دانشگاه تبریز، صمیمانه تبریک می‌گوید. این مراسم چهارشنبه ۱۵ مهر ۱۴۰۵ در پژوهشگاه ارتباطات و فناوری اطلاعات برگزار شد.</p>
<p>برای ایشان موفقیت و سربلندی روزافزون آرزومندیم.</p>
<p>در همین مراسم، شاخهٔ دانشجویی IEEE دانشگاه تبریز نیز <a href="/news/ieee-iran-section-top-branch-1405">از شاخه‌های برتر ایران</a> شناخته شد.</p>`,
    cover: 'awards-1405/2-plaques.jpg',
    // channel post 1159
    publishedAt: '2026-10-08T09:30:00',
    isFeatured: false,
    tags: [['ieee-iran-section', 'IEEE بخش ایران']],
  },
];
