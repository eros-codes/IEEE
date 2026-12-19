import Link from 'next/link';
import type { EventSpeakerRow } from '@/lib/content-types';
import { ROLE_EN, en as enText, enHref } from '@/lib/en';
import { ROLE_LABEL } from '@/lib/events';
import { speakerHref } from '@/lib/speakers';
import styles from './SpeakerCard.module.css';

const initials = (name: string) =>
  name
    .replace(/^(دکتر|مهندس|استاد)\s+/, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('‌');

/** A speaker or instructor: photo (or initials), name (to their page), headline. `card` is the conference grid tile. */
export function SpeakerCard({ p, variant = 'row', en }: { p: EventSpeakerRow; variant?: 'row' | 'card'; en?: boolean }) {
  const name = (en && enText(p.fullNameEn)) || p.fullNameFa;
  const headline = en ? (enText(p.headlineEn) ?? ROLE_EN[p.role]) : p.headlineFa || ROLE_LABEL[p.role];
  const photo = p.photoUrl ? (
    <img src={p.photoUrl} alt="" loading="lazy" className={styles.photo} />
  ) : (
    <span className={`${styles.photo} ${styles.initials}`} aria-hidden="true">
      {initials(name)}
    </span>
  );
  return (
    <div className={variant === 'card' ? styles.card : styles.row}>
      {photo}
      <div className={styles.text}>
        <strong>
          <Link href={en ? enHref(speakerHref(p.id)) : speakerHref(p.id)} className={styles.name}>
            {name}
          </Link>
        </strong>
        <span>{headline}</span>
      </div>
    </div>
  );
}
