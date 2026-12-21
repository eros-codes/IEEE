import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getSettings, listElections } from '@/lib/content';
import { featuresFrom } from '@/lib/features';
import { PHASE_LABEL, electionHref } from '@/lib/elections';
import { dateRange, faDigits } from '@/lib/fa';
import { PageIntro } from '@/components/site/PageIntro';
import { Icon } from '@/components/ui/Icon';
import styles from './elections.module.css';

export const revalidate = 300;
export async function generateMetadata(): Promise<Metadata> {
  // switched off: the 404 page's title, not the section's name
  if (!featuresFrom(await getSettings()).elections) return { title: 'صفحه یافت نشد', robots: { index: false } };
  return {
    title: 'انتخابات',
    description: 'انتخابات شورای مرکزی انجمن علمی-دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز: نامزدها، رأی‌گیری آنلاین و نتیجه‌ها.',
    alternates: { canonical: '/elections' },
  };
}

export default async function ElectionsPage() {
  // switched off for the site: as if the page didn't exist
  if (!featuresFrom(await getSettings()).elections) notFound();
  const all = await listElections();
  const live = all.filter((e) => ['upcoming', 'candidacy', 'voting'].includes(e.phase));
  const past = all.filter((e) => !live.includes(e));
  return (
    <>
      <PageIntro
        title="انتخابات"
        crumbs={[{ label: 'انتخابات' }]}
        lead="شورای مرکزی هر سال با رأی اعضای تأییدشدهٔ انجمن انتخاب می‌شود؛ به‌صورت آنلاین، محرمانه و با یک رأی برای هر نفر."
      />
      <div className={`wrap ${styles.page}`}>
        {all.length === 0 && <p className={styles.empty}>هنوز انتخاباتی برگزار نشده است.</p>}
        {live.length > 0 && (
          <ul className={styles.live}>
            {live.map((e) => (
              <li key={e.id}>
                <Link href={electionHref(e.slug)} className={styles.liveCard}>
                  <span className={`${styles.phase} ${styles[e.phase]}`}>
                    <i aria-hidden="true" />
                    {PHASE_LABEL[e.phase]}
                  </span>
                  <h2>{e.titleFa}</h2>
                  <span className={styles.meta}>
                    {faDigits(e.seats)} کرسی، رأی‌گیری {dateRange(e.votingStartsAt, e.votingEndsAt)}
                  </span>
                  <span className={styles.go}>
                    {e.phase === 'voting' ? 'رأی دهید' : e.phase === 'candidacy' ? 'نامزدها و ثبت‌نام' : 'جزئیات'} <Icon name="arrowNext" size={16} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {past.length > 0 && (
          <section className={styles.past} aria-labelledby="past-t">
            <h2 id="past-t">دوره‌های پیشین</h2>
            <ul>
              {past.map((e) => (
                <li key={e.id}>
                  <Link href={electionHref(e.slug)}>
                    <span>{e.titleFa}</span>
                    <span className={styles.pastMeta}>{PHASE_LABEL[e.phase]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
