'use client';

import { useEffect } from 'react';

/**
 * The root layout renders <html lang="fa" dir="rtl"> for the whole site. On a full page load of /en, DOC_LANG_SCRIPT
 * (in the root layout's <head>, so it runs before the first paint) switches the document to English / left-to-right;
 * this component does the same when the visitor arrives by client-side navigation, and puts it back when they move
 * on to a Persian page. The script can't live in the /en layout: React doesn't run a <script> it renders on the
 * client, and says so in the console.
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

export const DOC_LANG_SCRIPT = "if(/^\\/en(\\/|$)/.test(location.pathname)){document.documentElement.lang='en';document.documentElement.dir='ltr'}";
