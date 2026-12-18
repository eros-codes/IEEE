'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { fullName, useAuth } from '@/contexts/AuthContext';
import { canTeach } from '@/lib/teaching';
import { Avatar } from '../layout/Avatar';
import { TEACH_NAV, isActive } from '../layout/nav';
import { ButtonLink } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Loading } from '../ui/Spinner';
import styles from '../account/AccountShell.module.css';
import own from './teach.module.css';

/** The instructor panel's frame: the same sidebar as the account pages, with the panel's own sections. */
export function TeachShell({ children }: { children: React.ReactNode }) {
  const { status, user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (status === 'guest') router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [status, pathname, router]);

  if (status !== 'user' || !user) return <Loading label={status === 'guest' ? 'در حال انتقال به صفحهٔ ورود…' : undefined} />;
  if (!canTeach(user))
    return (
      <div className={`wrap ${own.denied}`}>
        <Icon name="lock" size={30} />
        <h1>این بخش مخصوص مدرس‌هاست</h1>
        <p>اگه قراره توی انجمن دوره تدریس کنی، ادمین برات دسترسی مدرس فعال می‌کنه.</p>
        <ButtonLink href="/account" variant="secondary">
          بازگشت به پنل کاربری
        </ButtonLink>
      </div>
    );

  return (
    <div className={`wrap ${styles.layout}`}>
      <aside className={styles.side} aria-label="منوی پنل مدرس">
        <div className={styles.me}>
          <Avatar user={user} size={44} />
          <div>
            <strong>{fullName(user)}</strong>
            <span className={styles.sub}>پنل مدرس</span>
          </div>
        </div>
        <nav aria-label="پنل مدرس" className={styles.nav}>
          {TEACH_NAV.map((n) => (
            <Link key={n.href} href={n.href} className={styles.item} aria-current={isActive(pathname, n.href) ? 'page' : undefined}>
              <Icon name={n.icon} size={18} />
              {n.label}
            </Link>
          ))}
          <Link href="/account" className={`${styles.item} ${styles.teach}`}>
            <Icon name="arrowBack" size={18} />
            پنل کاربری
          </Link>
        </nav>
      </aside>
      <div className={`${styles.content} ${own.content}`}>{children}</div>
    </div>
  );
}
