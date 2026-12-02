import styles from './Pill.module.css';

export type Tone = 'brand' | 'ok' | 'copper' | 'muted' | 'danger';

/** Small status badge with a dot: "ثبت‌نام باز است", "در جریان", "گواهی دارد". */
export function Pill({ tone = 'brand', dot = true, children, className }: { tone?: Tone; dot?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <span className={[styles.pill, styles[tone], className].filter(Boolean).join(' ')}>
      {dot && <span className={styles.dot} aria-hidden="true" />}
      {children}
    </span>
  );
}
