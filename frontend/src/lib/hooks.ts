'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

// ───────── the clock ─────────
/**
 * One shared ticking clock per interval: every component that asks for "now every 30s" reads the same store.
 * Its subscribe function is created once per interval and kept: useSyncExternalStore re-subscribes whenever that
 * function changes, and a re-subscribe that restarted the clock would change "now" on every render (a loop).
 */
type Clock = { now: number; listeners: Set<() => void>; timer?: ReturnType<typeof setInterval>; subscribe: (onChange: () => void) => () => void; read: () => number };
const clocks = new Map<number, Clock>();
function clock(everyMs: number): Clock {
  let c = clocks.get(everyMs);
  if (c) return c;
  const made: Clock = {
    now: Date.now(),
    listeners: new Set(),
    subscribe: (onChange) => {
      made.listeners.add(onChange);
      if (!made.timer) {
        made.now = Date.now(); // the first reader after a pause starts from the real time
        made.timer = setInterval(() => {
          made.now = Date.now();
          made.listeners.forEach((l) => l());
        }, everyMs);
      }
      return () => {
        made.listeners.delete(onChange);
        if (!made.listeners.size) {
          clearInterval(made.timer);
          made.timer = undefined;
        }
      };
    },
    read: () => made.now,
  };
  clocks.set(everyMs, (c = made));
  return c;
}
const noTime = () => null;

/**
 * The current time, ticking every `everyMs`. It is null during the server render and while hydrating, so text that
 * depends on "now" (countdowns, "in 2 days") never mismatches the cached HTML.
 */
export function useNow(everyMs = 30_000): number | null {
  const c = clock(everyMs);
  return useSyncExternalStore<number | null>(c.subscribe, c.read, noTime);
}

/** Seconds left until `until` (ms timestamp); 0 when passed (and on the server). Ticks once a second. */
export function useCountdown(until: number | null): number {
  const now = useNow(1000);
  return until && now !== null ? Math.max(0, Math.ceil((until - now) / 1000)) : 0;
}

// ───────── the URL ─────────
/**
 * Changes some query parameters of the current page (null or '' removes one). Replaces the history entry by default,
 * so typing in a search box doesn't add a step per keystroke; push=true for real navigation (e.g. opening a record).
 */
export function useSetQuery() {
  const params = useSearchParams();
  const path = usePathname();
  const router = useRouter();
  return useCallback(
    (next: Record<string, string | null>, push = false) => {
      const s = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(next)) {
        if (v) s.set(k, v);
        else s.delete(k);
      }
      const url = s.size ? `${path}?${s}` : path;
      if (push) router.push(url, { scroll: false });
      else router.replace(url, { scroll: false });
    },
    [params, path, router],
  );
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
 * A search box whose committed value lives in the URL (`value`, e.g. ?q=). Typing updates the box at once and commits
 * after a pause; when the URL changes from outside (back button, a link) the box follows it.
 */
export function useSearchBox(value: string, commit: (text: string) => void, delay = 400) {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    // adjusting state to a changed prop during render (react.dev: "you might not need an effect")
    setSeen(value);
    setText(value);
  }
  useEffect(() => {
    if (text.trim() === value) return;
    const t = setTimeout(() => commit(text.trim()), delay);
    return () => clearTimeout(t);
  }, [text, value, commit, delay]);
  return [text, setText] as const;
}

/**
 * An open/closed flag for a menu or drawer that closes by itself on navigation: it remembers the page it was opened
 * on, so on any other page it reads as closed (no effect, no extra render).
 */
export function usePageToggle() {
  const pathname = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const setOpen = useCallback(
    (v: boolean | ((open: boolean) => boolean)) => setOpenOn((prev) => ((typeof v === 'function' ? v(prev === pathname) : v) ? pathname : null)),
    [pathname],
  );
  return [openOn === pathname, setOpen] as const;
}

/** `value`, but only once it has stopped changing for `ms` (search-as-you-type). */
export function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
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
