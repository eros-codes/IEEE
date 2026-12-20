'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { fullName, useAuth } from '@/contexts/AuthContext';
import { isAdmin } from '@/lib/admin';
import { canTeach } from '@/lib/teaching';
import { MEMBERSHIP_LABEL } from '@/lib/types';
import { Avatar } from '../layout/Avatar';
import { ACCOUNT_NAV, isActive } from '../layout/nav';
import { Icon } from '../ui/Icon';
import { Loading } from '../ui/Spinner';
import styles from './AccountShell.module.css';

export function AccountShell({ children }: { children: React.ReactNode }) {
  const { status, user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const leaving = useRef(false); // signed out on purpose: go home, not to the login page

  useEffect(() => {
    if (status === 'guest' && !leaving.current) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [status, pathname, router]);

  if (status !== 'user' || !user) return <Loading label={status === 'guest' ? 'در حال انتقال به صفحهٔ ورود…' : undefined} />;

  const m = user.membership;
  return (
    <div className={`wrap ${styles.layout}`}>
      <aside className={styles.side} aria-label="منوی پنل کاربری">
        <div className={styles.me}>
          <Avatar user={user} size={44} />
          <div>
            <strong>{fullName(user)}</strong>
            <span className={m?.status === 'approved' ? styles.approved : styles.sub}>{m ? MEMBERSHIP_LABEL[m.status] : 'هنوز عضو نشده‌اید'}</span>
          </div>
        </div>
        <nav aria-label="حساب کاربری" className={styles.nav}>
          {ACCOUNT_NAV.map((n) => (
            <Link key={n.href} href={n.href} className={styles.item} aria-current={isActive(pathname, n.href) ? 'page' : undefined}>
              <Icon name={n.icon} size={18} />
              {n.label}
            </Link>
          ))}
          {isAdmin(user) && (
            <Link href="/admin" className={`${styles.item} ${styles.teach}`}>
              <Icon name="grid" size={18} />
              پنل مدیریت
            </Link>
          )}
          {canTeach(user) && (
            <Link href="/teach" className={`${styles.item} ${styles.teach}`}>
              <Icon name="layers" size={18} />
              پنل مدرس
            </Link>
          )}
          <button
            type="button"
            className={`${styles.item} ${styles.logout}`}
            onClick={() => {
              leaving.current = true;
              router.replace('/');
              void logout();
            }}
          >
            <Icon name="logout" size={18} />
            خروج
          </button>
        </nav>
      </aside>
      <div className={styles.content}>{children}</div>
    </div>
  );
}

/** Title row of an account page (title, optional actions on the other side). */
export function PageHead({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className={styles.head}>
      <h1>{title}</h1>
      {children && <div className={styles.headActions}>{children}</div>}
    </div>
  );
}

/** A white card with a title, as the profile page's sections. */
export function Panel({ title, children, actions, id }: { title?: string; children: React.ReactNode; actions?: React.ReactNode; id?: string }) {
  return (
    <section className={styles.panel} id={id} aria-labelledby={title && id ? `${id}-t` : undefined}>
      {(title || actions) && (
        <div className={styles.panelHead}>
          {title && <h2 id={id ? `${id}-t` : undefined}>{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}
