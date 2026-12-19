import type { Metadata } from 'next';
import { getAchievements } from '@/lib/content';
import type { Achievement } from '@/lib/content-types';
import { faDigits, isoToJalali } from '@/lib/fa';
import { PageIntro } from '@/components/site/PageIntro';
import { Icon } from '@/components/ui/Icon';
import styles from './achievements.module.css';

export const revalidate = 3600;
export const metadata: Metadata = {
  title: 'افتخارات',
  description: 'مقام‌هایی که اعضای انجمن علمی دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز از مسابقه‌های ملی و بین‌المللی به تبریز آوردن.',
  alternates: { canonical: '/achievements', languages: { fa: '/achievements', en: '/en/achievements', 'x-default': '/achievements' } },
};

const RANKS: [RegExp, number][] = [
  [/اول|برتر|first|1st/i, 1],
  [/دوم|second|2nd/i, 2],
  [/سوم|third|3rd/i, 3],
];
const rankOf = (a: Achievement) => RANKS.find(([re]) => re.test(a.rankLabelFa ?? ''))?.[1] ?? null;
const yearOf = (a: Achievement) => (a.achievedAt ? (isoToJalali(a.achievedAt)?.y ?? null) : null);

function Rank({ a, className }: { a: Achievement; className: string }) {
  const r = rankOf(a);
  return (
    <span className={className} aria-hidden="true">
      {r ? `#${r}` : <Icon name="trophy" size={30} />}
    </span>
  );
}

export default async function AchievementsPage() {
  const all = await getAchievements();
  const featured = all.filter((a) => a.isFeatured).slice(0, 4);
  const years = new Map<number | 0, Achievement[]>();
  for (const a of all) {
    const y = yearOf(a) ?? 0;
    years.set(y, [...(years.get(y) ?? []), a]);
  }
  const timeline = [...years.entries()].sort((a, b) => (b[0] || -1) - (a[0] || -1));

  return (
    <>
      <PageIntro title="افتخارات" crumbs={[{ label: 'افتخارات' }]} lead="مقام‌هایی که اعضای انجمن از مسابقه‌های ملی و بین‌المللی به تبریز آوردن." />
      <div className={`wrap ${styles.page}`}>
        {all.length === 0 ? (
          <p className={styles.empty}>فهرست افتخارها به‌زودی این‌جا منتشر می‌شه.</p>
        ) : (
          <>
            {featured.length > 0 && (
              <ul className={styles.featured} aria-label="افتخارهای برجسته">
                {featured.map((a) => (
                  <li key={a.id} className={styles.fCard}>
                    <Rank a={a} className={styles.fRank} />
                    <strong>{a.rankLabelFa ?? a.titleFa}</strong>
                    {a.competitionName && (
                      <span className={styles.fComp} dir="auto">
                        {a.competitionName}
                      </span>
                    )}
                    {yearOf(a) && <span className={`${styles.fYear} mono`}>{faDigits(yearOf(a)!)}</span>}
                  </li>
                ))}
              </ul>
            )}
            <ol className={styles.timeline}>
              {timeline.map(([y, list]) => (
                <li key={y} className={styles.year}>
                  <h2 className={styles.yearNum}>{y ? faDigits(y) : 'بدون تاریخ'}</h2>
                  <ul className={styles.cards}>
                    {list.map((a) => (
                      <li key={a.id} className={styles.card}>
                        <Rank a={a} className={styles.rank} />
                        <div>
                          <h3 dir="auto">{a.titleFa}</h3>
                          {a.descriptionFa && <p dir="auto">{a.descriptionFa}</p>}
                          {a.people && (
                            <span className={styles.people}>
                              <Icon name="users" size={15} />
                              {a.people}
                            </span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </>
  );
}
