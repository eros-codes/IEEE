import s from './StagingBar.module.css';

/** Shown on every page of the trial server (NEXT_PUBLIC_SITE_STAGE=staging). */
export function StagingBar() {
  return (
    <div className={s.bar} role="note" data-testid="staging-bar">
      <strong>نسخهٔ آزمایشی</strong>
      <span>پرداخت‌ها واقعی نیستند و همهٔ اطلاعات پیش از راه‌اندازی پاک می‌شود.</span>
    </div>
  );
}
