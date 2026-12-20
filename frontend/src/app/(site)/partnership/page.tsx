import type { Metadata } from 'next';
import { getSettings, getSponsors, setting, siteStats } from '@/lib/content';
import { faDigits } from '@/lib/fa';
import { Partnership } from '@/components/contact/Partnership';
import { PageIntro } from '@/components/site/PageIntro';
import { Icon, type IconName } from '@/components/ui/Icon';
import styles from './partnership.module.css';

export const revalidate = 3600;
export const metadata: Metadata = {
  title: 'همکاری و حمایت',
  description: 'با حمایت از رویدادهای انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز، مستقیماً با دانشجویان فعال و علاقه‌مند مهندسی شمال‌غرب کشور در ارتباط باشید.',
  alternates: { canonical: '/partnership', languages: { fa: '/partnership', en: '/en/partnership', 'x-default': '/partnership' } },
};

const WHY: { icon: IconName; title: string; text: string }[] = [
  { icon: 'users', title: 'دسترسی به استعداد', text: 'دانشجویان مهندسی برق، کامپیوتر و مکاترونیک که به دنبال کارآموزی و نخستین شغل خود هستند.' },
  { icon: 'eye', title: 'دیده شدن برند', text: 'لوگو روی سایت، پوستر و گواهی‌ها؛ معرفی در کانال‌ها و نشریهٔ انجمن.' },
  { icon: 'book', title: 'کارگاه مشترک', text: 'برگزاری کارگاه با فناوری یا محصول شما برای دانشجویان.' },
];

const plus = (n: number) => (n >= 20 ? `${faDigits(n.toLocaleString('en-US'))}+` : faDigits(n));

export default async function PartnershipPage() {
  const [settings, sponsors, stats] = await Promise.all([getSettings(), getSponsors(), siteStats()]);
  const proposal = setting(settings, 'partnership.proposal_url');
  const reach = Number(setting(settings, 'partnership.stat_attendees')) || null;
  const followers = Number(setting(settings, 'partnership.stat_followers')) || null;
  const facts = [
    stats.members && { n: plus(stats.members), label: 'عضو فعال' },
    stats.events && { n: plus(stats.events), label: 'رویداد برگزارشده' },
    reach && { n: plus(reach), label: 'شرکت‌کننده در سال' },
    followers && { n: plus(followers), label: 'دنبال‌کنندهٔ کانال‌ها' },
  ].filter((x): x is { n: string; label: string } => !!x);

  return (
    <>
      <PageIntro
        title="همکاری و حمایت"
        crumbs={[{ label: 'همکاری و حمایت' }]}
        lead="با حمایت از رویدادهای IEEE دانشگاه تبریز، مستقیماً با دانشجویان فعال و علاقه‌مند مهندسی شمال‌غرب کشور در ارتباط باشید."
      >
        <div className={styles.cta}>
          {/^https?:\/\//.test(proposal) && (
            <a href={proposal} target="_blank" rel="noopener noreferrer" className={styles.primary}>
              <Icon name="download" size={16} />
              دریافت پروپوزال (PDF)
            </a>
          )}
          <a href="#form" className={styles.secondary}>
            تماس با دبیر مالی
          </a>
        </div>
      </PageIntro>
      <div className={`wrap ${styles.page}`}>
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
        <section className={styles.sec} aria-labelledby="why-t">
          <h2 id="why-t">چرا IEEE تبریز؟</h2>
          <ul className={styles.why}>
            {WHY.map((w) => (
              <li key={w.title}>
                <Icon name={w.icon} size={24} />
                <strong>{w.title}</strong>
                <span>{w.text}</span>
              </li>
            ))}
          </ul>
        </section>
        <Partnership />
        {sponsors.length > 0 && (
          <section className={styles.sec} aria-labelledby="sp-t">
            <h2 id="sp-t">حامیان پیشین</h2>
            <ul className={styles.logos}>
              {sponsors.map((s) => {
                const inner = s.logoUrl ? <img src={s.logoUrl} alt={s.nameFa} loading="lazy" /> : <span>{s.nameFa}</span>;
                return (
                  <li key={s.id}>
                    {s.website ? (
                      <a href={s.website} target="_blank" rel="noopener noreferrer sponsored" title={s.nameFa}>
                        {inner}
                      </a>
                    ) : (
                      <div title={s.nameFa}>{inner}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
