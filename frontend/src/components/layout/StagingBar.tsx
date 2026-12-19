'use client';

import { usePathname } from 'next/navigation';
import { isEnPath } from '@/lib/lang';
import s from './StagingBar.module.css';

/** Shown on every page of the trial server (NEXT_PUBLIC_SITE_STAGE=staging), in the page's language. */
export function StagingBar() {
  const en = isEnPath(usePathname());
  return (
    <div className={s.bar} role="note" data-testid="staging-bar" lang={en ? 'en' : 'fa'} dir={en ? 'ltr' : 'rtl'}>
      <strong>{en ? 'Test version' : 'نسخهٔ آزمایشی'}</strong>
      <span>{en ? 'Payments are not real, and all data will be deleted before launch.' : 'پرداخت‌ها واقعی نیستند و همهٔ اطلاعات پیش از راه‌اندازی پاک می‌شود.'}</span>
    </div>
  );
}
