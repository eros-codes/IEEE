import type { TeamMember } from '@/lib/content-types';
import { Icon } from '@/components/ui/Icon';
import { TeamBio } from './TeamBio';
import styles from './TeamGrid.module.css';

/** Round portraits with name, role, the start of their introduction and the person's own links. */
export function TeamGrid({ list, compact = false }: { list: TeamMember[]; compact?: boolean }) {
  return (
    <ul className={`${styles.grid} ${compact ? styles.six : ''}`}>
      {list.map((m) => {
        const photo = (
          <span className={`${styles.photo} ${m.photoUrl ? '' : 'ph'}`}>
            {m.photoUrl ? <img src={m.photoUrl} alt="" loading="lazy" decoding="async" /> : <span aria-hidden="true">{m.fullNameFa.trim().slice(0, 1)}</span>}
          </span>
        );
        const role = (
          <>
            {m.positionFa}
            {m.committeeFa && `، ${m.committeeFa}`}
          </>
        );
        return (
          <li key={m.id} className={styles.card}>
            {photo}
            <strong>{m.fullNameFa}</strong>
            <span className={styles.role}>{role}</span>
            {m.bioFa && <TeamBio member={m} role={role} photo={photo} />}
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
        );
      })}
    </ul>
  );
}
