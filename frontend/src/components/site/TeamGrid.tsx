import type { TeamMember } from '@/lib/content-types';
import { en as enText } from '@/lib/en';
import { Icon } from '@/components/ui/Icon';
import { BrandIcon } from '@/components/ui/BrandIcon';
import { TeamBio } from './TeamBio';
import styles from './TeamGrid.module.css';

/** Round portraits with name, role, the start of their introduction and the person's own links. `en`: English names and roles only. */
export function TeamGrid({ list, compact = false, en }: { list: TeamMember[]; compact?: boolean; en?: boolean }) {
  // in English each card reads its English fields (the page only passes members with an English name and position)
  const rows = en
    ? list.map((m) => ({ ...m, fullNameFa: enText(m.fullNameEn) ?? '', positionFa: enText(m.positionEn) ?? '', committeeFa: enText(m.committeeEn), bioFa: enText(m.bioEn) }))
    : list;
  return (
    <ul className={`${styles.grid} ${compact ? styles.six : ''}`}>
      {rows.map((m) => {
        const photo = (
          <span className={`${styles.photo} ${m.photoUrl ? '' : 'ph'}`}>
            {m.photoUrl ? <img src={m.photoUrl} alt="" loading="lazy" decoding="async" /> : <span aria-hidden="true">{m.fullNameFa.trim().slice(0, 1)}</span>}
          </span>
        );
        const role = (
          <>
            {m.positionFa}
            {m.committeeFa && (en ? `, ${m.committeeFa}` : `، ${m.committeeFa}`)}
          </>
        );
        return (
          <li key={m.id} className={styles.card}>
            {photo}
            <strong>{m.fullNameFa}</strong>
            <span className={styles.role}>{role}</span>
            {m.bioFa && <TeamBio member={m} role={role} photo={photo} en={en} />}
            {(m.linkedinUrl || m.githubUrl) && (
              <span className={styles.links}>
                {m.linkedinUrl && (
                  <a href={m.linkedinUrl} target="_blank" rel="noopener noreferrer" aria-label={en ? `${m.fullNameFa} on LinkedIn` : `لینکدین ${m.fullNameFa}`}>
                    <BrandIcon name="linkedin" size={17} />
                  </a>
                )}
                {m.githubUrl && (
                  <a href={m.githubUrl} target="_blank" rel="noopener noreferrer" aria-label={en ? `${m.fullNameFa} on GitHub` : `گیت‌هاب ${m.fullNameFa}`}>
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
