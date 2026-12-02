import Link from 'next/link';
import type { Episode } from '@/lib/content-types';
import { faDigits } from '@/lib/fa';
import { clockOf, itemHref } from '@/lib/publications';
import { Icon } from '@/components/ui/Icon';
import styles from './EpisodeRow.module.css';

export function EpisodeRow({ e, pub, special }: { e: Episode; pub: string; special?: boolean }) {
  return (
    <Link href={itemHref(pub, e.slug)} className={styles.row}>
      <span className={styles.play} aria-hidden="true">
        <Icon name="play" size={16} strokeWidth={2.4} />
      </span>
      <span className={styles.text}>
        <strong>
          {e.titleFa}
          {special && <span className={styles.tag}>ویژه‌نامه</span>}
        </strong>
        {e.guests && <span>مهمان: {e.guests}</span>}
      </span>
      <span className={`${styles.meta} mono`} dir="ltr" aria-label={`قسمت ${faDigits(e.episodeNumber)}`}>
        EP {String(e.episodeNumber).padStart(2, '0')}
        {e.durationSeconds ? ` · ${clockOf(e.durationSeconds)}` : ''}
      </span>
    </Link>
  );
}
