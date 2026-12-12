'use client';

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';
export const THEME_KEY = 'ieee-theme';

/**
 * Runs in <head> before the first paint: a saved choice wins, otherwise the system setting.
 * Kept tiny and dependency-free because it is inlined into every page.
 */
export const themeScript = `(function(){try{var t=localStorage.getItem('${THEME_KEY}');if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t}catch(e){}try{if(/(?:^|;\\s*)(?:__Host-)?csrf_token=/.test(document.cookie))document.documentElement.dataset.auth='maybe'}catch(e){}})()`;

interface ThemeValue {
  theme: Theme;
  toggle: () => void;
  set: (t: Theme) => void;
}

const ThemeContext = createContext<ThemeValue | null>(null);

// The theme lives on <html data-theme> (the inline script sets it before the first paint). React reads it from there:
// 'light' on the server and while hydrating (so the HTML matches), the real value right after.
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
function subscribe(onChange: () => void) {
  listeners.add(onChange);
  // follow the system while the visitor hasn't picked one
  const mq = matchMedia('(prefers-color-scheme: dark)');
  const onSystem = () => {
    try {
      if (localStorage.getItem(THEME_KEY)) return;
    } catch {
      /* private mode: follow the system */
    }
    document.documentElement.dataset.theme = mq.matches ? 'dark' : 'light';
    notify();
  };
  mq.addEventListener('change', onSystem);
  return () => {
    listeners.delete(onChange);
    mq.removeEventListener('change', onSystem);
  };
}
const read = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(subscribe, read, () => 'light' as Theme);

  const set = useCallback((t: Theme) => {
    document.documentElement.dataset.theme = t;
    try {
      localStorage.setItem(THEME_KEY, t);
    } catch {
      // private mode: works for this page only
    }
    notify();
  }, []);
  const toggle = useCallback(() => set(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'), [set]);

  const value = useMemo(() => ({ theme, toggle, set }), [theme, toggle, set]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const v = useContext(ThemeContext);
  if (!v) throw new Error('useTheme outside ThemeProvider');
  return v;
}
