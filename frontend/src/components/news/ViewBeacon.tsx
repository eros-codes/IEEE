'use client';

import { useEffect } from 'react';
import { api } from '@/lib/api';

/**
 * Counts one view of an article. The page itself is cached, so the server can't count its own renders;
 * the browser reports once per tab session, after the reader has actually stayed for a moment.
 */
export function ViewBeacon({ slug }: { slug: string }) {
  useEffect(() => {
    const key = `viewed:${slug}`;
    try {
      if (sessionStorage.getItem(key)) return;
    } catch {
      /* storage blocked: count anyway */
    }
    const t = setTimeout(() => {
      try {
        sessionStorage.setItem(key, '1');
      } catch {
        /* ignore */
      }
      void api(`/posts/${encodeURIComponent(slug)}/view`, { method: 'POST', keepalive: true }).catch(() => undefined);
    }, 3000);
    return () => clearTimeout(t);
  }, [slug]);
  return null;
}
