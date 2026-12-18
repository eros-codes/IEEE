'use client';

import { useEffect } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import styles from '../not-found.module.css';

/**
 * An admin page crashed while drawing (a bug, or data it didn't expect). The panel's frame (menu, header) stays, so
 * the admin can retry or go to another section instead of losing the whole panel to the site-wide error page.
 */
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <section className={styles.main} aria-labelledby="admin-error-title">
      <h1 id="admin-error-title">این بخش پنل باز نشد</h1>
      <p className={styles.text}>مشکلی پیش اومد. دوباره امتحان کن؛ اگه باز هم نشد، صفحه رو تازه کن یا از منو به بخش دیگه‌ای برو.</p>
      <div className={styles.actions}>
        <Button onClick={() => retry()}>دوباره امتحان کن</Button>
        <ButtonLink href="/admin" variant="secondary">
          پیشخوان
        </ButtonLink>
      </div>
    </section>
  );
}
