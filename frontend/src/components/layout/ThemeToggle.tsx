'use client';

import { useTheme } from '@/contexts/ThemeContext';
import { Icon } from '../ui/Icon';
import styles from './Header.module.css';

/** Both icons are rendered; CSS shows the one for the current theme, so server and client HTML match. */
export function ThemeToggle({ en }: { en?: boolean }) {
  const { toggle } = useTheme();
  return (
    <button type="button" className={styles.iconBtn} onClick={toggle} aria-label={en ? 'Switch light / dark theme' : 'تغییر تم روشن و تیره'}>
      <span className="logo-light">
        <Icon name="moon" size={18} />
      </span>
      <span className="logo-dark">
        <Icon name="sun" size={18} />
      </span>
    </button>
  );
}
