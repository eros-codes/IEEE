'use client';

import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import styles from './SaveBar.module.css';

/**
 * Unsaved changes on a narrow screen: the editor's own save button is in the side column, which drops below the
 * whole form when the panel is one column wide. This bar keeps it in reach at the bottom of the screen while
 * there's something to save. On a wide panel the side column is sticky and this bar isn't shown.
 */
export function SaveBar({ show, label, busy, onSave }: { show: boolean; label: string; busy: boolean; onSave: () => void }) {
  if (!show) return null;
  return (
    <div className={styles.bar} role="region" aria-label="تغییرات ذخیره‌نشده">
      <span>تغییرات ذخیره‌نشده</span>
      <Button size="sm" onClick={onSave} loading={busy} disabled={busy}>
        <Icon name="check" size={15} />
        {label}
      </Button>
    </div>
  );
}
