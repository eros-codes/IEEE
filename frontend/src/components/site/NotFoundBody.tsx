import { ButtonLink } from '@/components/ui/Button';
import styles from '@/app/not-found.module.css';

/** The 404 content: its own page for unknown addresses (app/not-found) and inside the site's frame for notFound(). */
export function NotFoundBody() {
  return (
    <div className={styles.main}>
      <p className={styles.code} aria-hidden="true">
        404
      </p>
      {/* a trace that breaks in the middle: the circuit is open */}
      <svg className={styles.trace} viewBox="0 0 1200 80" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 62H430l40-40h60" className={styles.live} />
        <circle cx="536" cy="22" r="7" className={styles.liveDot} />
        <path d="m560 6 14 14-12 4 14 16" className={styles.spark} />
        <path d="m626 30 14 14-12 4 14 16" className={styles.spark} />
        <circle cx="664" cy="58" r="7" className={styles.deadDot} />
        <path d="M670 58h60l20 4H1200" className={styles.dead} />
      </svg>
      <h1>مدار این‌جا قطع است!</h1>
      <p className={styles.text}>صفحهٔ مورد نظر یافت نشد؛ ممکن است جابه‌جا شده یا لینک آن نادرست باشد.</p>
      <div className={styles.actions}>
        <ButtonLink href="/">صفحهٔ اصلی</ButtonLink>
        <ButtonLink href="/search" variant="secondary">
          جستجو در سایت
        </ButtonLink>
      </div>
    </div>
  );
}
