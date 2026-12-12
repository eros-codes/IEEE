'use client';

import { useEffect } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import styles from '../not-found.module.css';

/**
 * A page of the site could not be rendered — almost always the API being unreachable for a moment. Header and
 * footer (the layout) stay; the visitor gets a retry instead of an empty page that looks like "no events".
 */
export default function SiteError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = error instanceof Error && 'digest' in error ? String((error as Error & { digest?: string }).digest ?? '') : '';
  return (
    <section className={styles.main} aria-labelledby="site-error-title">
      <p className={styles.code} aria-hidden="true">
        503
      </p>
      <h1 id="site-error-title">الان به سرور نمی‌رسیم</h1>
      <p className={styles.text}>این صفحه موقتاً بالا نیامد. چند ثانیهٔ دیگر دوباره امتحان کن؛ اگر درست نشد، کمی بعد سر بزن.</p>
      <div className={styles.actions}>
        <Button onClick={() => retry()}>دوباره امتحان کن</Button>
        <ButtonLink href="/" variant="secondary">
          صفحهٔ اصلی
        </ButtonLink>
      </div>
      {digest && (
        <p className={styles.text} dir="ltr">
          <small>ref: {digest}</small>
        </p>
      )}
    </section>
  );
}
