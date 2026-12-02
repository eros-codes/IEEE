import Link from 'next/link';
import type { ComponentProps } from 'react';
import styles from './Button.module.css';
import { Spinner } from './Spinner';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg' | 'icon';

interface Common {
  variant?: Variant;
  size?: Size;
  full?: boolean;
  className?: string;
}

const cls = ({ variant = 'primary', size = 'md', full, className }: Common) =>
  [styles.btn, styles[variant], styles[size], full && styles.full, className].filter(Boolean).join(' ');

export function Button({ variant, size, full, className, loading, children, disabled, type = 'button', ...rest }: Common & ComponentProps<'button'> & { loading?: boolean }) {
  return (
    <button type={type} className={cls({ variant, size, full, className })} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading && <Spinner size={16} />}
      {children}
    </button>
  );
}

export function ButtonLink({ variant, size, full, className, ...rest }: Common & ComponentProps<typeof Link>) {
  return <Link className={cls({ variant, size, full, className })} {...rest} />;
}
