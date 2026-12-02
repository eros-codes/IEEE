import { Icon } from './Icon';
import styles from './Cover.module.css';

/** A cover photo, or the striped placeholder with a small "عکس" label until the branch uploads one. */
export function Cover({ src, alt = '', label = 'عکس', className, eager }: { src?: string | null; alt?: string; label?: string; className?: string; eager?: boolean }) {
  return (
    <div className={[styles.cover, !src && 'ph', className].filter(Boolean).join(' ')}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" />
      ) : (
        label && <span className={styles.label} aria-hidden="true">
          <Icon name="camera" size={14} />
          {label}
        </span>
      )}
    </div>
  );
}
