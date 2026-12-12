import type { Metadata } from 'next';
import Link from 'next/link';
import { getSettings, getTeam, setting, siteStats } from '@/lib/content';
import { faDigits } from '@/lib/fa';
import { ContactForm } from '@/components/contact/ContactForm';
import { ContactInfo } from '@/components/contact/ContactInfo';
import { PageIntro } from '@/components/site/PageIntro';
import { TeamGrid } from '@/components/site/TeamGrid';
import { Icon } from '@/components/ui/Icon';
import styles from './about.module.css';

export const revalidate = 3600;
export const metadata: Metadata = {
  title: 'دربارهٔ ما',
  description: 'شاخهٔ دانشجویی IEEE دانشگاه تبریز: شورای مرکزی، دبیرها و راه‌های ارتباط با ما.',
  alternates: { canonical: '/about' },
};

const plus = (n: number) => (n >= 20 ? `${faDigits(n.toLocaleString('en-US'))}+` : faDigits(n));

export default async function AboutPage() {
  const [settings, team, stats] = await Promise.all([getSettings(), getTeam(), siteStats()]);
  const founded = stats.founded ?? (Number(setting(settings, 'site.founded_year')) || null);
  const facts = [
    stats.events ? { n: plus(stats.events), label: 'رویداد برگزارشده' } : null,
    stats.members ? { n: plus(stats.members), label: 'عضو فعال' } : null,
    stats.awards ? { n: faDigits(stats.awards), label: 'افتخار ملی و بین‌المللی' } : null,
    founded ? { n: faDigits(founded), label: 'سال تأسیس' } : null,
  ].filter((x): x is { n: string; label: string } => !!x);

  return (
    <>
      <PageIntro
        title="دربارهٔ ما"
        crumbs={[{ label: 'دربارهٔ ما' }]}
        lead={`${founded ? `از ${faDigits(founded)}، ` : ''}یه جمع دانشجویی که با هم یاد می‌گیره و می‌سازه؛ با شورای مرکزی، دبیرها و راه‌های ارتباط با ما آشنا شو.`}
      />
      <div className="wrap">
        <section className={styles.story} aria-labelledby="story">
          <div>
            <h2 id="story">جایی برای ساختن، یاد گرفتن و دیده شدن</h2>
            <p>
              شاخهٔ دانشجویی IEEE دانشگاه تبریز زیرمجموعهٔ بخش ایران IEEE، بزرگ‌ترین سازمان حرفه‌ای مهندسی دنیاست. ما رویداد، کارگاه، مسابقه و دوره برگزار می‌کنیم و نشریه و پادکست
              خودمون رو داریم.
            </p>
            <p>عضویت در شاخه رایگانه و برای همهٔ دانشجوهای علاقه‌مند، از هر دانشگاهی، بازه.</p>
            <div className={styles.cta}>
              <Link href="/account/membership" className={styles.ctaMain}>
                درخواست عضویت
              </Link>
              <Link href="/achievements">افتخارهای شاخه</Link>
              <Link href="/gallery">گالری</Link>
            </div>
          </div>
          {facts.length > 0 && (
            <dl className={styles.facts}>
              {facts.map((f) => (
                <div key={f.label}>
                  <dt>{f.label}</dt>
                  <dd>{f.n}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        {team.council.length > 0 && (
          <section className={styles.sec} id="council" aria-labelledby="council-t">
            <div className={styles.head}>
              <h2 id="council-t">شورای مرکزی</h2>
              <Link href="/elections" className={styles.more}>
                انتخابات <Icon name="arrowNext" size={16} />
              </Link>
            </div>
            <TeamGrid list={team.council} />
          </section>
        )}

        {team.secretary.length > 0 && (
          <section className={styles.sec} id="secretaries" aria-labelledby="sec-t">
            <div className={styles.head}>
              <h2 id="sec-t">دبیرها</h2>
              <Link href="/contact" className={styles.more}>
                دبیر شو <Icon name="arrowNext" size={16} />
              </Link>
            </div>
            <TeamGrid list={team.secretary} cols={6} />
          </section>
        )}

        <section className={styles.contact} id="contact">
          <div className={styles.contactForm}>
            <ContactForm title="با ما در تماس باشید" />
          </div>
          <ContactInfo settings={settings} title="اطلاعات تماس" />
        </section>
      </div>
    </>
  );
}
