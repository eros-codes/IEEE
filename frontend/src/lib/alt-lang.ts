'use client';

/** The page's override for the header's language switch (see lang.ts): one at a time, set on mount, cleared on unmount. */
import { useSyncExternalStore } from 'react';

let current: string | null = null;
const listeners = new Set<() => void>();
export function setAltLang(href: string | null) {
  current = href;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useAltLang = () =>
  useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
