'use client';

import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import type { Banner as B } from '@/lib/content-types';
import { Icon } from '@/components/ui/Icon';
import { Countdown } from './Countdown';
import styles from './Banner.module.css';

const KEY = 'ieee-banner-closed';

// which banner version was closed, kept in localStorage (shared by tabs; null on the server and in private mode)
const listeners = new Set<() => void>();
function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener('storage', onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onChange);
  };
}
function readClosed(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // private mode: always shown
  }
}
function writeClosed(v: string) {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    /* private mode: closes for this page view only */
  }
  listeners.forEach((l) => l());
}

const external = (u: string) => /^https?:\/\//.test(u);
function Go({ href, className, children }: { href: string; className: string; children: React.ReactNode }) {
  return external(href) ? (
    <a href={href} className={className} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ) : (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

/** The admin's current announcement (a deadline, a live event, a new issue). Closing it hides this banner only. */
export function Banner({ b, visual, en }: { b: B; visual: React.ReactNode; en?: boolean }) {
  // the English landing shows the English wording (it only passes banners that have an English title)
  const t = en
    ? {
        tag: b.tagEn,
        title: b.titleEn ?? b.titleFa,
        body: b.bodyEn,
        button: b.buttonLabelEn || 'More',
        second: b.secondaryLabelEn || 'Details',
        until: b.countdownLabelEn || 'Time left',
        region: 'Announcement',
        close: 'Close announcement',
      }
    : {
        tag: b.tagFa,
        title: b.titleFa,
        body: b.bodyFa,
        button: b.buttonLabelFa || 'بیشتر',
        second: b.secondaryLabelFa || 'جزئیات',
        until: b.countdownLabelFa || 'زمان باقی‌مانده',
        region: 'اطلاعیه',
        close: 'بستن اطلاعیه',
      };
  const version = `${b.id}:${b.updatedAt ?? ''}`; // an edited banner shows again
  const [closedHere, setClosedHere] = useState(false);
  const closedStored = useSyncExternalStore(subscribe, readClosed, () => null) === version;
  if (closedStored || closedHere) return null;
  const close = () => {
    setClosedHere(true);
    writeClosed(version);
  };
  // the API only sends a banner that is still showing; a countdown that has passed shows zeros
  const until = b.countdownTo;
  return (
    <section className={styles.banner} aria-label={t.region}>
      <div className={styles.vis} aria-hidden="true">
        {b.imageUrl ? <img src={b.imageUrl} alt="" /> : visual}
      </div>
      <div className={styles.txt}>
        {t.tag && (
          <span className={styles.tag}>
            <span className={styles.dot} />
            {t.tag}
          </span>
        )}
        <h2>{t.title}</h2>
        {t.body && <p>{t.body}</p>}
      </div>
      <div className={styles.act}>
        {until && (
          <div className={styles.timer}>
            <span>{t.until}</span>
            <Countdown to={until} label={t.until} en={en} />
          </div>
        )}
        {b.linkUrl && (
          <Go href={b.linkUrl} className={styles.primary}>
            {t.button}
            <Icon name={en ? 'arrowBack' : 'arrowNext'} size={16} />
          </Go>
        )}
        {b.secondaryUrl && (
          <Go href={b.secondaryUrl} className={styles.secondary}>
            {t.second}
          </Go>
        )}
      </div>
      <button type="button" className={styles.x} onClick={close} aria-label={t.close}>
        <Icon name="close" size={16} />
      </button>
    </section>
  );
}
