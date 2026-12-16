import type { Issue } from '@/lib/content-types';
import styles from './IssueCover.module.css';

/** The issue's cover, or a drawn one (name and number) until the branch uploads it. */
export function IssueCover({ issue, name, size = 'md', accent }: { issue: Pick<Issue, 'issueNumber' | 'coverUrl'>; name: string; size?: 'sm' | 'md' | 'lg'; accent?: boolean }) {
  return (
    <span className={`${styles.cover} ${styles[size]} ${issue.coverUrl ? '' : accent ? styles.art : `${styles.art} ${styles.plain}`}`}>
      {issue.coverUrl ? (
        <img src={issue.coverUrl} alt="" loading="lazy" decoding="async" />
      ) : (
        <>
          <small>نشریهٔ علمی IEEE دانشگاه تبریز</small>
          <b>{name}</b>
          <span className="mono" dir="ltr">
            No. {issue.issueNumber}
          </span>
        </>
      )}
    </span>
  );
}
