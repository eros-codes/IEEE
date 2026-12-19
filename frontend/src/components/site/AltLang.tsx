'use client';

import { useEffect } from 'react';
import { setAltLang } from '@/lib/alt-lang';

/**
 * Tells the header's language switch where this page's twin is, when the usual /x ↔ /en/x isn't it: a news post or an
 * event with no English text points the switch at the English list instead. Renders nothing.
 */
export function AltLang({ href }: { href: string }) {
  useEffect(() => {
    setAltLang(href);
    return () => setAltLang(null);
  }, [href]);
  return null;
}
