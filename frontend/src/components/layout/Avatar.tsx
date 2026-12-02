import type { Me } from '@/lib/types';
import styles from './Avatar.module.css';

/** Photo if there is one, else the first letter of the Persian first name on the brand colour. */
export function Avatar({ user, size = 40 }: { user: Pick<Me, 'avatarUrl' | 'firstNameFa' | 'lastNameFa'>; size?: number }) {
  const initial = user.firstNameFa?.trim()[0] ?? '؟';
  return (
    <span className={styles.avatar} style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }} aria-hidden="true">
      {user.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- served by the API's /files, already resized on upload
        <img src={user.avatarUrl} alt="" width={size} height={size} />
      ) : (
        initial
      )}
    </span>
  );
}
