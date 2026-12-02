import { faDigits } from '@/lib/fa';
import styles from './ProgressRing.module.css';

/** A ring with the percentage in the middle. */
export function ProgressRing({ value, size = 56 }: { value: number; size?: number }) {
  const r = 20;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <span className={styles.ring} style={{ width: size, height: size }} role="img" aria-label={`${faDigits(v)} درصد`}>
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r={r} className={styles.bg} />
        <circle cx="24" cy="24" r={r} className={styles.fg} strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} />
      </svg>
      <b>{faDigits(v)}٪</b>
    </span>
  );
}
