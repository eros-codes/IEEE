'use client';

import { useEffect } from 'react';

/**
 * The root layout renders <html lang="fa" dir="rtl"> for the whole site. The English landing switches the document to
 * English / left-to-right while it is shown (the inline script in its layout does it before the first paint, this
 * covers client-side navigation) and puts it back when the visitor moves on to a Persian page.
 */
export function DocLang() {
  useEffect(() => {
    const html = document.documentElement;
    html.lang = 'en';
    html.dir = 'ltr';
    // every other page of the site is Persian
    return () => {
      html.lang = 'fa';
      html.dir = 'rtl';
    };
  }, []);
  return null;
}

export const DOC_LANG_SCRIPT = "document.documentElement.lang='en';document.documentElement.dir='ltr'";
