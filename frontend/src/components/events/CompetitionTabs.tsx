'use client';

import { useEffect, useId, useRef, useState } from 'react';
import styles from './CompetitionTabs.module.css';

export interface Tab {
  id: string;
  label: string;
  body: React.ReactNode;
}

/** Tabs for a competition page (results / rules / teams). The open tab follows the URL hash so it can be linked. */
export function CompetitionTabs({ tabs }: { tabs: Tab[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  const base = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.slice(1);
      if (tabs.some((t) => t.id === h)) setActive(h);
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, [tabs]);

  const select = (id: string, focus = false) => {
    setActive(id);
    history.replaceState(null, '', `#${id}`);
    if (focus) refs.current[tabs.findIndex((t) => t.id === id)]?.focus();
  };

  const onKey = (e: React.KeyboardEvent, i: number) => {
    // RTL: the next tab is to the left
    const step = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0;
    if (step) {
      e.preventDefault();
      select(tabs[(i + step + tabs.length) % tabs.length].id, true);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      select(tabs[e.key === 'Home' ? 0 : tabs.length - 1].id, true);
    }
  };

  if (!tabs.length) return null;
  return (
    <div className={styles.wrap}>
      <div role="tablist" aria-label="بخش‌های مسابقه" className={styles.list}>
        {tabs.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${base}-${t.id}-tab`}
            aria-controls={`${base}-${t.id}`}
            aria-selected={active === t.id}
            tabIndex={active === t.id ? 0 : -1}
            className={styles.tab}
            onClick={() => select(t.id)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`${base}-${t.id}`} aria-labelledby={`${base}-${t.id}-tab`} hidden={active !== t.id} className={styles.panel}>
          {t.body}
        </div>
      ))}
    </div>
  );
}
