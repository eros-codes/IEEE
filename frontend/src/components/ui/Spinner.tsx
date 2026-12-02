import styles from './Spinner.module.css';

export function Spinner({ size = 20, label }: { size?: number; label?: string }) {
  return (
    <span className={styles.spin} style={{ width: size, height: size }} role={label ? 'status' : undefined} aria-label={label} aria-hidden={label ? undefined : true} />
  );
}

/** Centered loader for a panel or a page that is waiting for data. */
export function Loading({ label = 'در حال بارگذاری…' }: { label?: string }) {
  return (
    <div className={styles.block}>
      <Spinner size={24} />
      <span>{label}</span>
    </div>
  );
}
