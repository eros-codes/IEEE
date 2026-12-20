import { Icon, type IconName } from '@/components/ui/Icon';
import styles from '@/app/(site)/about/about.module.css';

/** From the branch's brochure: what IEEE is, how it came about, where it is in daily life, its societies, why join. */
const TIMELINE = [
  { year: '۱۸۸۴', title: 'تولد AIEE', text: 'انجمن مهندسان برق آمریکا برای توسعهٔ دانش و فناوری برق، سیستم‌های قدرت و ارتباطات تأسیس شد.' },
  { year: '۱۹۱۲', title: 'شکل‌گیری IRE', text: 'با پیشرفت رادیو و ارتباطات بی‌سیم، مؤسسهٔ مهندسان رادیو برای این حوزهٔ نوظهور شکل گرفت.' },
  { year: '۱۹۶۳', title: 'تولد IEEE', text: 'در اول ژانویهٔ ۱۹۶۳ این دو سازمان ادغام شدند و IEEE پدید آمد؛ جامعه‌ای که امروز طیف گسترده‌ای از مهندسی و فناوری را پوشش می‌دهد.' },
  { year: 'IEEE Day', title: 'جشن یک جامعهٔ جهانی', text: 'از سال ۲۰۰۹، هر سال در نخستین سه‌شنبهٔ اکتبر و به یاد نخستین گردهمایی مهندسان در ۱۸۸۴، در سراسر جهان جشن گرفته می‌شود.' },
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
          <h2 id="ieee-t">IEEE چیست؟</h2>
        </div>
        <div className={styles.two}>
          <div className={styles.text}>
            <p>
              IEEE مخفف <span lang="en">Institute of Electrical and Electronics Engineers</span>، یعنی «مؤسسهٔ مهندسان برق و الکترونیک» است؛ اما امروز بسیار فراتر از یک انجمن تخصصی
              برق و الکترونیک فعالیت می‌کند. این سازمان بین‌المللی زمینهٔ همکاری مهندسان، دانشجویان و پژوهشگران را در حوزه‌های گوناگون فناوری فراهم کرده است؛ از مهندسی برق و
              کامپیوتر گرفته تا مخابرات، رباتیک و هوش مصنوعی.
            </p>
            <p>
              هدف اصلی آن پیشبرد فناوری و به‌کارگیری آن برای ساختن جهانی بهتر است:{' '}
              <span lang="en" className={styles.motto}>
                Advancing Technology for Humanity
              </span>
            </p>
            <p>
              شاید کمتر به آن فکر کرده باشیم، اما بسیاری از فناوری‌هایی که هر روز از آن‌ها استفاده می‌کنیم بر پایهٔ استانداردهای IEEE کار می‌کنند: Wi‑Fi بر پایهٔ IEEE 802.11،
              شبکه‌های کابلی Ethernet بر پایهٔ IEEE 802.3 و محاسبات اعشاری رایانه‌ها بر پایهٔ IEEE 754. همین استانداردها هستند که دستگاه‌های شرکت‌های مختلف را با زبانی مشترک به هم
              متصل می‌کنند؛ و امروز نیز در هوش مصنوعی، اینترنت اشیا و شبکه‌های هوشمند برق نقش مهمی در شکل‌دادن به فناوری‌های آینده دارند.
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
          <h2 id="soc-t">انجمن‌های تخصصی؛ برای هر علاقه، یک مسیر</h2>
        </div>
        <p className={styles.intro}>
          دنیای مهندسی گسترده است و قرار نیست همه از یک مسیر بروند. IEEE انجمن‌های تخصصی (Society) متعددی دارد که هر کدام بر یک حوزه تمرکز دارند. لازم نیست از روز نخست متخصص باشید؛
          کافی است علاقه‌مند باشید، مسیر خود را پیدا کنید و در کنار دیگران بیاموزید و بسازید.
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
              چرا عضو شوید؟ فراتر از کلاس درس
            </h2>
            <p>
              برخی مهارت‌ها را نه در جزوه می‌توان یافت و نه در جلسهٔ امتحان. در کارگاه‌ها و دوره‌های انجمن مهارت‌های تازه می‌آموزید، در تیم‌های دانشجویی دست به کار می‌شوید و کار
              گروهی، مدیریت و ارائه را تجربه می‌کنید؛ با دانشجویان، استادان و فعالان صنعت آشنا می‌شوید و رزومه‌ای می‌سازید که برای اشتغال، ادامهٔ تحصیل یا راه‌اندازی کسب‌وکار به
              کارتان می‌آید.
            </p>
          </div>
          <div className={styles.text}>
            <h2 className={styles.h2}>از تبریز تا سراسر جهان</h2>
            <p>
              عضویت در IEEE از همین دانشگاه آغاز می‌شود، اما به آن محدود نمی‌ماند: با پیوستن به IEEE وارد جامعه‌ای جهانی با حدود ۵۰۰ هزار عضو در بیش از ۱۹۰ کشور می‌شوید که مهندسان،
              پژوهشگران و دانشجویان سراسر جهان را به یکدیگر پیوند می‌دهد. جهان چندان هم دور نیست؛ گاهی نخستین قدم همین‌جاست.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

const TIMELINE_EN = [
  { year: '1884', title: 'AIEE is founded', text: 'The American Institute of Electrical Engineers is set up to advance electrical power, power systems and communications.' },
  { year: '1912', title: 'IRE is formed', text: 'As radio and wireless communication grew, the Institute of Radio Engineers formed for the new field.' },
  { year: '1963', title: 'IEEE is born', text: 'On 1 January 1963 the two merged into IEEE, which today covers a wide range of engineering and technology.' },
  {
    year: 'IEEE Day',
    title: 'A worldwide celebration',
    text: 'Since 2009, held every year on the first Tuesday of October in memory of the first gathering of engineers in 1884.',
  },
];

const SOCIETIES_EN: { icon: IconName; name: string; text: string }[] = [
  { icon: 'grid', name: 'Computer Society', text: 'Programming, computing and artificial intelligence' },
  { icon: 'settings', name: 'Robotics and Automation Society', text: 'Robots and intelligent systems' },
  { icon: 'sun', name: 'Power & Energy Society', text: 'Electric power, power plants and renewable energy' },
  { icon: 'online', name: 'Communications Society', text: 'The internet, wireless and next-generation networks' },
  { icon: 'shield', name: 'Engineering in Medicine and Biology Society', text: 'Technology for human health' },
];

/** The same introduction to IEEE, for /en/about. */
export function AboutIeeeEn() {
  return (
    <>
      <section className={styles.sec} aria-labelledby="ieee-t">
        <div className={styles.head}>
          <h2 id="ieee-t">What is IEEE?</h2>
        </div>
        <div className={styles.two}>
          <div className={styles.text}>
            <p>
              IEEE stands for the Institute of Electrical and Electronics Engineers, but today it reaches far beyond electrical and electronic engineering. It brings engineers,
              students and researchers together across technology: electrical and computer engineering, telecommunications, robotics and artificial intelligence.
            </p>
            <p>
              Its purpose is to advance technology and use it to build a better world: <span className={styles.motto}>Advancing Technology for Humanity</span>
            </p>
            <p>
              Much of the technology we use every day runs on IEEE standards: Wi‑Fi on IEEE 802.11, wired Ethernet on IEEE 802.3 and computer floating-point arithmetic on IEEE 754.
              These standards give devices from different makers a common language, and IEEE now plays a large part in shaping artificial intelligence, the Internet of Things and
              smart grids.
            </p>
          </div>
          <ol className={styles.timeline} aria-label="A short history of IEEE">
            {TIMELINE_EN.map((t) => (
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
          <h2 id="soc-t">Societies: a path for every interest</h2>
        </div>
        <p className={styles.intro}>
          Engineering is a big world and not everyone takes the same road. IEEE has technical societies, each focused on one field. You don&apos;t need to be an expert on day one:
          be curious, find your path and learn and build alongside others.
        </p>
        <ul className={styles.societies}>
          {SOCIETIES_EN.map((s) => (
            <li key={s.name}>
              <Icon name={s.icon} size={20} />
              <strong>{s.name}</strong>
              <span>{s.text}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.sec} aria-labelledby="why-t">
        <div className={styles.two}>
          <div className={styles.text}>
            <h2 id="why-t" className={styles.h2}>
              Why join? Beyond the classroom
            </h2>
            <p>
              Some things you won&apos;t find in lecture notes or exams. Here you pick up new skills in workshops and courses, get hands-on in student teams, practise teamwork,
              management and presenting, meet students, professors and people from industry, and build a CV that helps with a job, further study or starting a business.
            </p>
          </div>
          <div className={styles.text}>
            <h2 className={styles.h2}>From Tabriz to the world</h2>
            <p>
              IEEE membership starts at this university but doesn&apos;t end here: it joins you to a worldwide community of about 500,000 members in more than 190 countries,
              linking engineers, researchers and students everywhere. The world isn&apos;t so far away; sometimes the first step is right here.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
