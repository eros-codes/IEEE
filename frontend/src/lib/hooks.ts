'use client';

import { useCallback, useEffect, useState } from 'react';

/** Seconds left until `until` (ms timestamp); 0 when passed. Ticks once a second. */
export function useCountdown(until: number | null): number {
  const left = () => (until ? Math.max(0, Math.ceil((until - Date.now()) / 1000)) : 0);
  const [sec, setSec] = useState(left);
  useEffect(() => {
    setSec(left());
    if (!until) return;
    const t = setInterval(() => {
      const s = left();
      setSec(s);
      if (s <= 0) clearInterval(t);
    }, 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [until]);
  return sec;
}

/** 102 → "01:42" */
export const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/** Field errors keyed by field name, with a helper that clears one when the user edits it. */
export function useErrors<K extends string>() {
  const [errors, setErrors] = useState<Partial<Record<K, string>>>({});
  const clear = useCallback((k: K) => setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e)), []);
  return { errors, setErrors, clear };
}

/**
 * The current time, ticking every `everyMs`. It is null during the server render and the first client render,
 * so text that depends on "now" (countdowns, "in 2 days") never mismatches the cached HTML.
 */
export function useNow(everyMs = 30_000): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

/** Copies text to the clipboard; resolves false when the browser refuses. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
