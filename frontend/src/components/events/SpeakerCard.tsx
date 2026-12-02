import type { EventSpeakerRow } from '@/lib/content-types';
import { ROLE_LABEL } from '@/lib/events';
import styles from './SpeakerCard.module.css';

const initials = (name: string) =>
  name
    .replace(/^(دکتر|مهندس|استاد)\s+/, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('‌');

/** A speaker or instructor: photo (or initials), name, headline. `card` is the conference grid tile. */
export function SpeakerCard({ p, variant = 'row' }: { p: EventSpeakerRow; variant?: 'row' | 'card' }) {
  const photo = p.photoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={p.photoUrl} alt="" loading="lazy" className={styles.photo} />
  ) : (
    <span className={`${styles.photo} ${styles.initials}`} aria-hidden="true">
      {initials(p.fullNameFa)}
    </span>
  );
  return (
    <div className={variant === 'card' ? styles.card : styles.row}>
      {photo}
      <div className={styles.text}>
        <strong>{p.fullNameFa}</strong>
        <span>{p.headlineFa || ROLE_LABEL[p.role]}</span>
      </div>
    </div>
  );
}
