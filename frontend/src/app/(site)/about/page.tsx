import type { Metadata } from 'next';
import Link from 'next/link';
import { getFaqs, getSettings, getTeam, listPublications, setting, siteStats } from '@/lib/content';
import { featuresFrom, isElectionsHref } from '@/lib/features';
import { faDigits } from '@/lib/fa';
import { advisorName, orgJsonLd } from '@/lib/org';
import { SITE_URL } from '@/lib/site';
import { Faq } from '@/components/site/Faq';
import { JsonLd } from '@/components/site/JsonLd';
import { ContactForm } from '@/components/contact/ContactForm';
import { ContactInfo } from '@/components/contact/ContactInfo';
import { PageIntro } from '@/components/site/PageIntro';
import { AboutIeee } from '@/components/site/AboutIeee';
import { TeamGrid } from '@/components/site/TeamGrid';
import { Icon } from '@/components/ui/Icon';
import styles from './about.module.css';

export const revalidate = 3600;
export const metadata: Metadata = {
  title: 'دربارهٔ ما',
  description: 'انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز: شورای مرکزی، دبیرها و راه‌های ارتباط با ما.',
  alternates: { canonical: '/about', languages: { fa: '/about', en: '/en/about', 'x-default': '/about' } },
};

const plus = (n: number) => (n >= 20 ? `${faDigits(n.toLocaleString('en-US'))}+` : faDigits(n));

export default async function AboutPage() {
  const [settings, team, stats, faqs, publications] = await Promise.all([getSettings(), getTeam(), siteStats(), getFaqs('about'), listPublications()]);
  // the podcast is mentioned once there is one with episodes
  const hasPodcast = publications.some((p) => p.pubType === 'podcast' && (p.itemCount ?? 0) > 0);
  const elections = featuresFrom(settings).elections;
  const founded = stats.founded ?? (Number(setting(settings, 'site.founded_year')) || null);
  const facts = [
    stats.events ? { n: plus(stats.events), label: 'رویداد برگزارشده' } : null,
    stats.members ? { n: plus(stats.members), label: 'عضو فعال' } : null,
    stats.awards ? { n: faDigits(stats.awards), label: 'افتخار ملی و بین‌المللی' } : null,
    founded ? { n: faDigits(founded), label: 'سال تأسیس' } : null,
  ].filter((x): x is { n: string; label: string } => !!x);

  const advisor = advisorName(settings);

  return (
    <>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'AboutPage', url: `${SITE_URL}/about`, inLanguage: 'fa', mainEntity: orgJsonLd(settings) }} />
      <PageIntro
        title="دربارهٔ ما"
        crumbs={[{ label: 'دربارهٔ ما' }]}
        lead={`${founded ? `از سال ${faDigits(founded)}، ` : ''}جمعی دانشجویی که با هم می‌آموزند و می‌سازند؛ با شورای مرکزی، دبیران و راه‌های ارتباط با انجمن آشنا شوید.`}
      />
      <div className="wrap">
        <section className={styles.story} aria-labelledby="story">
          <div>
            <h2 id="story">مهندسی، فراتر از مرزها</h2>
            <p>
              ما در دانشگاه تبریز پیوند میان دو هویت هستیم: از یک‌سو <strong>شاخهٔ دانشجویی IEEE</strong>، زیرمجموعهٔ بخش ایران IEEE (بزرگ‌ترین نهاد حرفه‌ای مهندسی جهان)، و از سوی
              دیگر یک <strong>انجمن علمی-دانشجویی</strong> پویا زیر نظر وزارت علوم. در این فضا، دانش دانشگاهی را به مهارت‌های عملی و ارتباطات بین‌المللی پیوند می‌دهیم.
            </p>
            <p>
              <strong>کاری که انجام می‌دهیم:</strong> رویدادها، کارگاه‌های تخصصی، بوت‌کمپ‌ها و مسابقات فنی را برنامه‌ریزی می‌کنیم و با انتشار{' '}
              {hasPodcast ? 'نشریهٔ علمی و پادکست انجمن' : 'نشریهٔ علمی انجمن'}، دانش روز را به اشتراک می‌گذاریم.
            </p>
            <p>
              <strong>عضویت در خانوادهٔ ما:</strong> ثبت‌نام و استفاده از خدمات سایت رایگان است و درهای این جمع به روی همهٔ دانشجویان علاقه‌مند، از هر رشته و دانشگاهی، باز است.
            </p>
            {advisor && (
              <p>
                استاد مشاور انجمن: <strong>{advisor}</strong>
              </p>
            )}
            <div className={styles.cta}>
              <Link href="/account/membership" className={styles.ctaMain}>
                درخواست عضویت
              </Link>
              <Link href="/achievements">افتخارات انجمن</Link>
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

        <AboutIeee />

        {team.map((g) => (
          <section key={g.id} className={styles.sec} id={g.slug} aria-labelledby={`${g.slug}-t`}>
            <div className={styles.head}>
              <h2 id={`${g.slug}-t`}>{g.nameFa}</h2>
              {g.linkLabelFa && g.linkUrl && (elections || !isElectionsHref(g.linkUrl)) && (
                <SectionLink href={g.linkUrl}>
                  {g.linkLabelFa} <Icon name="arrowNext" size={16} />
                </SectionLink>
              )}
            </div>
            {g.introFa && <p className={styles.intro}>{g.introFa}</p>}
            <TeamGrid list={g.members} compact={g.compact} />
          </section>
        ))}

        <Faq items={faqs} wrap={false} />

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

/** A page of this site through the router; any other address in a new tab. */
function SectionLink({ href, children }: { href: string; children: React.ReactNode }) {
  return href.startsWith('/') ? (
    <Link href={href} className={styles.more}>
      {children}
    </Link>
  ) : (
    <a href={href} className={styles.more} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}
