import type { Metadata } from 'next';
import { getAchievements } from '@/lib/content';
import type { Achievement } from '@/lib/content-types';
import { EN_NAME, en, enYear, hasPersian } from '@/lib/en';
import { PageIntro } from '@/components/site/PageIntro';
import { Icon } from '@/components/ui/Icon';
import styles from '@/app/(site)/achievements/achievements.module.css';

export const revalidate = 3600;
export const metadata: Metadata = {
  title: 'Achievements',
  description: `Awards that members of the ${EN_NAME} have brought home from national and international competitions.`,
  alternates: { canonical: '/en/achievements', languages: { fa: '/achievements', en: '/en/achievements', 'x-default': '/achievements' } },
};

const RANKS: [RegExp, number][] = [
  [/first|1st|winner|best/i, 1],
  [/second|2nd/i, 2],
  [/third|3rd/i, 3],
];
const rankOf = (a: Achievement) => RANKS.find(([re]) => re.test(a.rankLabelEn ?? ''))?.[1] ?? null;
const yearOf = (a: Achievement) => (a.achievedAt ? Number(enYear(a.achievedAt)) : null);
/** a competition name that isn't in Persian (many are English names already) */
const comp = (a: Achievement) => (a.competitionName && !hasPersian(a.competitionName) ? a.competitionName : null);

function Rank({ a, className }: { a: Achievement; className: string }) {
  const r = rankOf(a);
  return (
    <span className={className} aria-hidden="true">
      {r ? `#${r}` : <Icon name="trophy" size={30} />}
    </span>
  );
}

/** The achievements that have an English title, by Gregorian year. */
export default async function EnglishAchievements() {
  const all = (await getAchievements()).filter((a) => en(a.titleEn));
  const featured = all.filter((a) => a.isFeatured).slice(0, 4);
  const years = new Map<number, Achievement[]>();
  for (const a of all) {
    const y = yearOf(a) ?? 0;
    years.set(y, [...(years.get(y) ?? []), a]);
  }
  const timeline = [...years.entries()].sort((a, b) => (b[0] || -1) - (a[0] || -1));

  return (
    <>
      <PageIntro en title="Achievements" crumbs={[{ label: 'Achievements' }]} lead="Awards our members have brought home from national and international competitions." />
      <div className={`wrap ${styles.page}`}>
        {all.length === 0 ? (
          <p className={styles.empty}>Our list of achievements will be published here soon.</p>
        ) : (
          <>
            {featured.length > 0 && (
              <ul className={styles.featured} aria-label="Highlights">
                {featured.map((a) => (
                  <li key={a.id} className={styles.fCard}>
                    <Rank a={a} className={styles.fRank} />
                    <strong>{en(a.rankLabelEn) ?? en(a.titleEn)}</strong>
                    {comp(a) && <span className={styles.fComp}>{comp(a)}</span>}
                    {yearOf(a) && <span className={`${styles.fYear} mono`}>{yearOf(a)}</span>}
                  </li>
                ))}
              </ul>
            )}
            <ol className={styles.timeline}>
              {timeline.map(([y, list]) => (
                <li key={y} className={styles.year}>
                  <h2 className={styles.yearNum}>{y || 'Undated'}</h2>
                  <ul className={styles.cards}>
                    {list.map((a) => (
                      <li key={a.id} className={styles.card}>
                        <Rank a={a} className={styles.rank} />
                        <div>
                          <h3>{en(a.titleEn)}</h3>
                          {en(a.descriptionEn) && <p>{en(a.descriptionEn)}</p>}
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
