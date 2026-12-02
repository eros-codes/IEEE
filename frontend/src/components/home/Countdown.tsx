'use client';

import { faDigits } from '@/lib/fa';
import { useNow } from '@/lib/hooks';
import styles from './Countdown.module.css';

const pad = (n: number, en?: boolean) => (en ? String(n).padStart(2, '0') : faDigits(String(n).padStart(2, '0')));

/** Day / hour / minute (and second) boxes until `to`. Empty boxes until the browser knows the time (no hydration mismatch). */
export function Countdown({ to, seconds, label, en }: { to: string; seconds?: boolean; label?: string; en?: boolean }) {
  const now = useNow(seconds ? 1000 : 30_000);
  const left = now === null ? null : Math.max(0, Math.floor((new Date(to).getTime() - now) / 1000));
  const parts = left === null ? null : { d: Math.floor(left / 86_400), h: Math.floor((left % 86_400) / 3600), m: Math.floor((left % 3600) / 60), s: left % 60 };
  const cells: [string, number | undefined][] = [
    [en ? 'days' : 'روز', parts?.d],
    [en ? 'hrs' : 'ساعت', parts?.h],
    [en ? 'min' : 'دقیقه', parts?.m],
    ...(seconds ? ([[en ? 'sec' : 'ثانیه', parts?.s]] as [string, number | undefined][]) : []),
  ];
  return (
    <div className={styles.cd} role="timer" aria-label={label ?? (en ? 'Time left' : 'زمان باقی‌مانده')} aria-live="off">
      {cells.map(([name, v]) => (
        <span key={name} className={styles.cell}>
          <b>{v === undefined ? '–' : pad(v, en)}</b>
          <i>{name}</i>
        </span>
      ))}
    </div>
  );
}
