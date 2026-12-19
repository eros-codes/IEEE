import Link from 'next/link';
import { faDigits } from '@/lib/fa';
import { Icon } from '@/components/ui/Icon';
import styles from './Pagination.module.css';

/** Page links that keep the other query parameters. Shows the first, last and the pages around the current one. */
export function Pagination({ page, pages, href, en }: { page: number; pages: number; href: (p: number) => string; en?: boolean }) {
  if (pages <= 1) return null;
  // the arrow that points back in this direction of reading (right in Persian, left in English)
  const back = en ? 'arrowNext' : 'arrowBack';
  const fwd = en ? 'arrowBack' : 'arrowNext';
  const num = (n: number) => (en ? String(n) : faDigits(n));
  const nums = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const list = [...nums].sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  list.forEach((n, i) => {
    if (i && n - list[i - 1] > 1) out.push('gap');
    out.push(n);
  });
  return (
    <nav className={styles.pager} aria-label={en ? 'Pages' : 'صفحه‌ها'}>
      {page > 1 ? (
        <Link href={href(page - 1)} className={styles.item} aria-label={en ? 'Previous page' : 'صفحهٔ قبل'} rel="prev">
          <Icon name={back} size={16} />
        </Link>
      ) : (
        <span className={`${styles.item} ${styles.off}`} aria-hidden="true">
          <Icon name={back} size={16} />
        </span>
      )}
      {out.map((n, i) =>
        n === 'gap' ? (
          <span key={`g${i}`} className={styles.gap} aria-hidden="true">
            …
          </span>
        ) : (
          <Link key={n} href={href(n)} className={styles.item} aria-current={n === page ? 'page' : undefined}>
            {num(n)}
          </Link>
        ),
      )}
      {page < pages ? (
        <Link href={href(page + 1)} className={styles.item} aria-label={en ? 'Next page' : 'صفحهٔ بعد'} rel="next">
          <Icon name={fwd} size={16} />
        </Link>
      ) : (
        <span className={`${styles.item} ${styles.off}`} aria-hidden="true">
          <Icon name={fwd} size={16} />
        </span>
      )}
    </nav>
  );
}
