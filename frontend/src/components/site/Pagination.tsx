import Link from 'next/link';
import { faDigits } from '@/lib/fa';
import { Icon } from '@/components/ui/Icon';
import styles from './Pagination.module.css';

/** Page links that keep the other query parameters. Shows the first, last and the pages around the current one. */
export function Pagination({ page, pages, href }: { page: number; pages: number; href: (p: number) => string }) {
  if (pages <= 1) return null;
  const nums = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const list = [...nums].sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  list.forEach((n, i) => {
    if (i && n - list[i - 1] > 1) out.push('gap');
    out.push(n);
  });
  return (
    <nav className={styles.pager} aria-label="صفحه‌ها">
      {page > 1 ? (
        <Link href={href(page - 1)} className={styles.item} aria-label="صفحهٔ قبل" rel="prev">
          <Icon name="arrowBack" size={16} />
        </Link>
      ) : (
        <span className={`${styles.item} ${styles.off}`} aria-hidden="true">
          <Icon name="arrowBack" size={16} />
        </span>
      )}
      {out.map((n, i) =>
        n === 'gap' ? (
          <span key={`g${i}`} className={styles.gap} aria-hidden="true">
            …
          </span>
        ) : (
          <Link key={n} href={href(n)} className={styles.item} aria-current={n === page ? 'page' : undefined}>
            {faDigits(n)}
          </Link>
        ),
      )}
      {page < pages ? (
        <Link href={href(page + 1)} className={styles.item} aria-label="صفحهٔ بعد" rel="next">
          <Icon name="arrowNext" size={16} />
        </Link>
      ) : (
        <span className={`${styles.item} ${styles.off}`} aria-hidden="true">
          <Icon name="arrowNext" size={16} />
        </span>
      )}
    </nav>
  );
}
