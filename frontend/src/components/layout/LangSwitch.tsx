'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAltLang } from '@/lib/alt-lang';
import { isEnPath, switchHref } from '@/lib/lang';
import styles from './Header.module.css';

/** «EN» on a Persian page, «فا» on an English one: to the same page in the other language when it has one. */
export function LangSwitch() {
  const pathname = usePathname();
  const override = useAltLang();
  const en = isEnPath(pathname);
  return (
    <Link href={switchHref(pathname, override)} className={`${styles.iconBtn} ${styles.lang}`} lang={en ? 'fa' : 'en'} hrefLang={en ? 'fa' : 'en'} data-testid="lang-switch">
      {/* the visible letters are part of the name (what a voice-control user says), the rest is for screen readers */}
      {en ? 'فا' : 'EN'}
      <span className="sr-only">{en ? ' نسخهٔ فارسی' : ' English version'}</span>
    </Link>
  );
}
