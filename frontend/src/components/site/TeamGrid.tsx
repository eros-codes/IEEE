import type { TeamMember } from '@/lib/content-types';
import { Icon } from '@/components/ui/Icon';
import styles from './TeamGrid.module.css';

/** Round portraits with name, role and the person's own links. */
export function TeamGrid({ list, cols = 5 }: { list: TeamMember[]; cols?: 5 | 6 }) {
  return (
    <ul className={`${styles.grid} ${cols === 6 ? styles.six : ''}`}>
      {list.map((m) => (
        <li key={m.id} className={styles.card}>
          <span className={`${styles.photo} ${m.photoUrl ? '' : 'ph'}`}>
            {m.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={m.photoUrl} alt="" loading="lazy" decoding="async" />
            ) : (
              <span aria-hidden="true">{m.fullNameFa.trim().slice(0, 1)}</span>
            )}
          </span>
          <strong>{m.fullNameFa}</strong>
          <span className={styles.role}>
            {m.positionFa}
            {m.committeeFa && ` · ${m.committeeFa}`}
          </span>
          {(m.linkedinUrl || m.githubUrl) && (
            <span className={styles.links}>
              {m.linkedinUrl && (
                <a href={m.linkedinUrl} target="_blank" rel="noopener noreferrer" aria-label={`لینکدین ${m.fullNameFa}`}>
                  <Icon name="linkedin" size={17} />
                </a>
              )}
              {m.githubUrl && (
                <a href={m.githubUrl} target="_blank" rel="noopener noreferrer" aria-label={`گیت‌هاب ${m.fullNameFa}`}>
                  <Icon name="github" size={17} />
                </a>
              )}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
