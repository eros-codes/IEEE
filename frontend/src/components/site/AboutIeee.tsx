import { Icon, type IconName } from '@/components/ui/Icon';
import styles from '@/app/(site)/about/about.module.css';

/** From the branch's brochure: what IEEE is, how it came about, where it is in daily life, its societies, why join. */
const TIMELINE = [
  { year: '۱۸۸۴', title: 'تولد AIEE', text: 'انجمن مهندسان برق آمریکا برای توسعهٔ دانش و فناوری برق، سیستم‌های قدرت و ارتباطات تأسیس شد.' },
  { year: '۱۹۱۲', title: 'شکل‌گیری IRE', text: 'با پیشرفت رادیو و ارتباطات بی‌سیم، مؤسسهٔ مهندسان رادیو برای این حوزهٔ نوظهور شکل گرفت.' },
  { year: '۱۹۶۳', title: 'تولد IEEE', text: 'اول ژانویهٔ ۱۹۶۳ این دو سازمان ادغام شدن و IEEE به وجود اومد؛ جامعه‌ای که امروز طیف گسترده‌ای از مهندسی و فناوری رو پوشش می‌ده.' },
  { year: 'IEEE Day', title: 'جشن یک جامعهٔ جهانی', text: 'از ۲۰۰۹ هر سال اولین سه‌شنبهٔ اکتبر، به یاد نخستین گردهمایی مهندسان در ۱۸۸۴، در سراسر دنیا جشن گرفته می‌شه.' },
];

const SOCIETIES: { icon: IconName; name: string; text: string }[] = [
  { icon: 'grid', name: 'Computer Society', text: 'برنامه‌نویسی، کامپیوتر و هوش مصنوعی' },
  { icon: 'settings', name: 'Robotics and Automation Society', text: 'ربات‌ها و سیستم‌های هوشمند' },
  { icon: 'sun', name: 'Power & Energy Society', text: 'برق، نیروگاه و انرژی‌های نو' },
  { icon: 'online', name: 'Communications Society', text: 'اینترنت، ارتباطات بی‌سیم و شبکه‌های نسل جدید' },
  { icon: 'shield', name: 'Engineering in Medicine and Biology Society', text: 'فناوری در خدمت سلامت انسان' },
];

export function AboutIeee() {
  return (
    <>
      <section className={styles.sec} aria-labelledby="ieee-t">
        <div className={styles.head}>
          <h2 id="ieee-t">IEEE یعنی چی؟</h2>
        </div>
        <div className={styles.two}>
          <div className={styles.text}>
            <p>
              IEEE مخفف <span lang="en">Institute of Electrical and Electronics Engineers</span>، یعنی «مؤسسهٔ مهندسان برق و الکترونیک» است؛ ولی امروز خیلی فراتر از یک انجمن تخصصی
              برق و الکترونیک کار می‌کنه. این سازمان بین‌المللی زمینهٔ همکاری مهندسان، دانشجوها و پژوهشگرها رو در حوزه‌های مختلف فناوری فراهم کرده؛ از مهندسی برق و کامپیوتر گرفته تا
              مخابرات، رباتیک و هوش مصنوعی.
            </p>
            <p>
              هدف اصلیش پیشبرد فناوری و استفاده از اون برای ساختن دنیایی بهتره:{' '}
              <span lang="en" className={styles.motto}>
                Advancing Technology for Humanity
              </span>
            </p>
            <p>
              شاید کمتر بهش فکر کرده باشیم، ولی خیلی از فناوری‌هایی که هر روز ازشون استفاده می‌کنیم با استانداردهای IEEE کار می‌کنن: Wi‑Fi بر پایهٔ IEEE 802.11، شبکه‌های کابلی
              Ethernet بر پایهٔ IEEE 802.3 و محاسبات اعشاری رایانه‌ها بر پایهٔ IEEE 754. همین استانداردهاست که دستگاه‌های شرکت‌های مختلف رو با یه زبان مشترک به هم وصل می‌کنه؛ و امروز
              هم در هوش مصنوعی، اینترنت اشیا و شبکه‌های هوشمند برق نقش مهمی در شکل دادن فناوری‌های آینده داره.
            </p>
          </div>
          <ol className={styles.timeline} aria-label="تاریخچهٔ IEEE">
            {TIMELINE.map((t) => (
              <li key={t.year}>
                <span className={styles.year}>{t.year}</span>
                <strong>{t.title}</strong>
                <p>{t.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={styles.sec} aria-labelledby="soc-t">
        <div className={styles.head}>
          <h2 id="soc-t">انجمن‌های تخصصی؛ هر علاقه‌ای یه مسیر</h2>
        </div>
        <p className={styles.intro}>
          دنیای مهندسی بزرگه و قرار نیست همه از یه مسیر برن. IEEE انجمن‌های تخصصی (Society) مختلفی داره که هر کدوم روی یه حوزه تمرکز دارن. لازم نیست از روز اول متخصص باشی؛ کافیه
          علاقه‌مند باشی، مسیرت رو پیدا کنی و کنار بقیه یاد بگیری و بسازی.
        </p>
        <ul className={styles.societies}>
          {SOCIETIES.map((s) => (
            <li key={s.name}>
              <Icon name={s.icon} size={20} />
              <strong lang="en">{s.name}</strong>
              <span>{s.text}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.sec} aria-labelledby="why-t">
        <div className={styles.two}>
          <div className={styles.text}>
            <h2 id="why-t" className={styles.h2}>
              چرا عضو بشی؟ فراتر از کلاس
            </h2>
            <p>
              یه چیزهایی رو نه توی جزوه پیدا می‌کنی، نه سر امتحان. اینجا توی کارگاه‌ها و دوره‌ها مهارت تازه یاد می‌گیری، توی تیم‌های دانشجویی دست به کار می‌شی و کار گروهی، مدیریت و
              ارائه رو تجربه می‌کنی؛ با دانشجوها، استادها و فعالان صنعت آشنا می‌شی و رزومه‌ای می‌سازی که برای کار، ادامهٔ تحصیل یا راه انداختن کسب‌وکار به دردت می‌خوره.
            </p>
          </div>
          <div className={styles.text}>
            <h2 className={styles.h2}>از تبریز تا همهٔ دنیا</h2>
            <p>
              عضویت در IEEE از همین دانشگاه شروع می‌شه، ولی همین‌جا تموم نمی‌شه: با پیوستن به IEEE وارد جامعه‌ای جهانی با بیش از ۵۰۰ هزار عضو در بیش از ۱۹۰ کشور می‌شی که مهندس‌ها،
              پژوهشگرها و دانشجوهای سراسر دنیا رو به هم وصل می‌کنه. دنیا اون‌قدرها هم دور نیست؛ گاهی اولین قدمش همین‌جاست.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
