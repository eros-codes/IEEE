import type { Metadata } from 'next';
import Link from 'next/link';
import { getSettings, getSponsors, setting, siteStats } from '@/lib/content';
import { EN_NAME, en } from '@/lib/en';
import { PageIntro } from '@/components/site/PageIntro';
import { Icon, type IconName } from '@/components/ui/Icon';
import pk from '@/components/contact/Partnership.module.css';
import styles from '@/app/(site)/partnership/partnership.module.css';

export const revalidate = 3600;
export const metadata: Metadata = {
  title: 'Partner with us',
  description: `Support the events of the ${EN_NAME} and meet active, motivated engineering students in north-west Iran.`,
  alternates: { canonical: '/en/partnership', languages: { fa: '/partnership', en: '/en/partnership', 'x-default': '/partnership' } },
};

const WHY: { icon: IconName; title: string; text: string }[] = [
  { icon: 'users', title: 'Access to talent', text: 'Electrical, computer and mechatronics students looking for internships and their first job.' },
  { icon: 'eye', title: 'Brand visibility', text: "Your logo on the website, posters and certificates; a feature in the branch's channels and magazine." },
  { icon: 'book', title: 'Joint workshops', text: 'Run a workshop on your technology or product for our students.' },
];

const TIERS: { value: string; name: string; perks: string[]; best?: boolean }[] = [
  { value: 'bronze', name: 'Bronze', perks: ['Logo on the event page', 'A feature on our Telegram channel'] },
  { value: 'silver', name: 'Silver', perks: ['Everything in Bronze', 'A booth at the event', 'Logo on the poster'] },
  { value: 'gold', name: 'Gold', perks: ['Everything in Silver', 'A 15-minute talk', 'Logo on the certificates', 'CVs of volunteers who agree to share them'], best: true },
  { value: 'partner', name: 'Annual partner', perks: ["Support for the whole year's events", 'A dedicated workshop', 'A page about you on our website'] },
];

const plus = (n: number) => (n >= 20 ? `${n.toLocaleString('en-US')}+` : String(n));

/** Why sponsor the branch, the packages, and how to get in touch (the request form itself is on the Persian page). */
export default async function EnglishPartnership() {
  const [settings, sponsors, stats] = await Promise.all([getSettings(), getSponsors(), siteStats()]);
  const proposal = setting(settings, 'partnership.proposal_url');
  const email = setting(settings, 'site.email');
  const reach = Number(setting(settings, 'partnership.stat_attendees')) || null;
  const followers = Number(setting(settings, 'partnership.stat_followers')) || null;
  const facts = [
    stats.members && { n: plus(stats.members), label: 'active members' },
    stats.events && { n: plus(stats.events), label: 'events held' },
    reach && { n: plus(reach), label: 'attendees a year' },
    followers && { n: plus(followers), label: 'followers on our channels' },
  ].filter((x): x is { n: string; label: string } => !!x);
  const named = sponsors.filter((s) => en(s.nameEn));

  return (
    <>
      <PageIntro
        en
        title="Partner with us"
        crumbs={[{ label: 'Partner with us' }]}
        lead="Support the events of IEEE University of Tabriz and meet active, motivated engineering students in north-west Iran."
      >
        <div className={styles.cta}>
          {/^https?:\/\//.test(proposal) && (
            <a href={proposal} target="_blank" rel="noopener noreferrer" className={styles.primary}>
              <Icon name="download" size={16} />
              Proposal (PDF, Persian)
            </a>
          )}
          <a href="#contact" className={styles.secondary}>
            Contact our finance secretary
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
          <h2 id="why-t">Why IEEE Tabriz?</h2>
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

        <section className={pk.sec} id="packages" aria-labelledby="pk-t">
          <h2 id="pk-t">Sponsorship packages</h2>
          <p className={pk.note}>The price of each package depends on the event; the proposal has the details, or our finance secretary will arrange them with you.</p>
          <ul className={pk.tiers}>
            {TIERS.map((t) => (
              <li key={t.value} className={`${pk.tier} ${pk[t.value]} ${t.best ? pk.best : ''}`}>
                <div className={pk.tierHead}>
                  <h3>{t.name}</h3>
                  {t.best && <span className={pk.badge}>Our pick</span>}
                </div>
                <ul>
                  {t.perks.map((p) => (
                    <li key={p}>
                      <Icon name="check" size={15} />
                      {p}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.sec} id="contact" aria-labelledby="ct-t">
          <h2 id="ct-t">Get in touch</h2>
          <p>
            {email ? (
              <>
                Email us at{' '}
                <a href={`mailto:${email}?subject=${encodeURIComponent('Partnership')}`} className="ltr">
                  {email}
                </a>{' '}
                with the package you have in mind, or use the{' '}
              </>
            ) : (
              'Use the '
            )}
            <Link href="/partnership#form" hrefLang="fa">
              request form on the Persian page
            </Link>
            .
          </p>
        </section>

        {named.length > 0 && (
          <section className={styles.sec} aria-labelledby="sp-t">
            <h2 id="sp-t">Past sponsors</h2>
            <ul className={styles.logos}>
              {named.map((s) => {
                const name = en(s.nameEn)!;
                const inner = s.logoUrl ? <img src={s.logoUrl} alt={name} loading="lazy" /> : <span>{name}</span>;
                return (
                  <li key={s.id}>
                    {s.website ? (
                      <a href={s.website} target="_blank" rel="noopener noreferrer sponsored" title={name}>
                        {inner}
                      </a>
                    ) : (
                      <div title={name}>{inner}</div>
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
