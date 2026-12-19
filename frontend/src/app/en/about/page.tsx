import type { Metadata } from 'next';
import Link from 'next/link';
import { getFaqs, getSettings, getTeam, setting, siteStats } from '@/lib/content';
import { EN_NAME, en, gregorianYear } from '@/lib/en';
import { advisorName, orgJsonLd } from '@/lib/org';
import { SITE_URL } from '@/lib/site';
import { ContactInfo } from '@/components/contact/ContactInfo';
import { AboutIeeeEn } from '@/components/site/AboutIeee';
import { Faq } from '@/components/site/Faq';
import { JsonLd } from '@/components/site/JsonLd';
import { PageIntro } from '@/components/site/PageIntro';
import { TeamGrid } from '@/components/site/TeamGrid';
import { Icon } from '@/components/ui/Icon';
import styles from '@/app/(site)/about/about.module.css';

export const revalidate = 3600;
export const metadata: Metadata = {
  title: 'About us',
  description: `The ${EN_NAME}: who we are, the central council and committees, and how to reach us.`,
  alternates: { canonical: '/en/about', languages: { fa: '/about', en: '/en/about', 'x-default': '/about' } },
};

const plus = (n: number) => (n >= 20 ? `${n.toLocaleString('en-US')}+` : String(n));

/** Who the branch is, its people (those with an English name and position) and its questions in English. */
export default async function EnglishAbout() {
  const [settings, team, stats, faqs] = await Promise.all([getSettings(), getTeam(), siteStats(), getFaqs('about')]);
  const founded = gregorianYear(String(stats.founded ?? setting(settings, 'site.founded_year')));
  const facts = [
    stats.events ? { n: plus(stats.events), label: 'events held' } : null,
    stats.members ? { n: plus(stats.members), label: 'active members' } : null,
    stats.awards ? { n: String(stats.awards), label: 'national and international awards' } : null,
    founded ? { n: String(founded), label: 'founded' } : null,
  ].filter((x): x is { n: string; label: string } => !!x);
  const advisor = advisorName(settings, true);
  const groups = team.map((g) => ({ ...g, members: g.members.filter((m) => en(m.fullNameEn) && en(m.positionEn)) })).filter((g) => en(g.nameEn) && g.members.length > 0);

  return (
    <>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'AboutPage', url: `${SITE_URL}/en/about`, inLanguage: 'en', mainEntity: orgJsonLd(settings) }} />
      <PageIntro
        en
        title="About us"
        crumbs={[{ label: 'About us' }]}
        lead={`${founded ? `Since ${founded}, a` : 'A'} student community that learns and builds together. Meet the central council and committees, and find out how to reach us.`}
      />
      <div className="wrap">
        <section className={styles.story} aria-labelledby="story">
          <div>
            <h2 id="story">Engineering beyond borders</h2>
            <p>
              We have two roles at once. We are an <strong>IEEE Student Branch</strong>, part of the IEEE Iran Section (IEEE is the world&apos;s largest technical professional
              organisation), and an independent <strong>student scientific association</strong> at the University of Tabriz under the Ministry of Science. On the site we call
              ourselves IEEE University of Tabriz.
            </p>
            <p>
              We run events, workshops, competitions and courses, and publish our own magazine. Signing up on the site is free, and membership is open to interested students from
              every university.
            </p>
            {advisor && (
              <p>
                Faculty advisor: <strong>{advisor}</strong>
              </p>
            )}
            <div className={styles.cta}>
              <Link href="/en/events" className={styles.ctaMain}>
                Our events
              </Link>
              <Link href="/en/achievements">Achievements</Link>
              <Link href="/en/gallery">Gallery</Link>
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

        <AboutIeeeEn />

        {groups.map((g) => (
          <section key={g.id} className={styles.sec} id={g.slug} aria-labelledby={`${g.slug}-t`}>
            <div className={styles.head}>
              <h2 id={`${g.slug}-t`}>{en(g.nameEn)}</h2>
            </div>
            {en(g.introEn) && <p className={styles.intro}>{en(g.introEn)}</p>}
            <TeamGrid list={g.members} compact={g.compact} en />
          </section>
        ))}

        <Faq items={faqs} wrap={false} en />

        <section className={styles.sec} id="contact" aria-labelledby="contact-t">
          <div className={styles.head}>
            <h2 id="contact-t">Get in touch</h2>
          </div>
          <ContactInfo settings={settings} title="Contact details" en />
          <p className={styles.intro}>
            <Icon name="mail" size={16} /> Our contact form is in Persian: <Link href="/about#contact">write to us there</Link>, or email us in English.
          </p>
        </section>
      </div>
    </>
  );
}
