'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { fullName, useAuth } from '@/contexts/AuthContext';
import { ADMIN_NAV, adminActive, has, isAdmin, type BadgeKey } from '@/lib/admin';
import { api } from '@/lib/api';
import { faDigits } from '@/lib/fa';
import { canTeach } from '@/lib/teaching';
import { Avatar } from '../layout/Avatar';
import { Logo } from '../layout/Logo';
import { ThemeToggle } from '../layout/ThemeToggle';
import { ButtonLink } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Loading } from '../ui/Spinner';
import styles from './AdminShell.module.css';
import { usePageToggle } from '@/lib/hooks';

export type Badges = Record<BadgeKey, number>;
const BadgeCtx = createContext<{ badges: Badges | null; refresh: () => void }>({ badges: null, refresh: () => {} });
/** Pages call refresh() after an action that changes a sidebar counter (approving a membership…). */
export const useBadges = () => useContext(BadgeCtx);

/**
 * The admin panel's frame: a sidebar with the sections this person's permissions open, a counter on the ones
 * waiting for someone, and the page. Guests go to the login page; signed-in people without an admin permission
 * see why they can't come in (instructors get a link to their own panel).
 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const { status, user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const leaving = useRef(false);
  const [badges, setBadges] = useState<Badges | null>(null);
  const [open, setOpen] = usePageToggle(); // closes on navigation
  const allowed = status === 'user' && isAdmin(user);

  useEffect(() => {
    if (status === 'guest' && !leaving.current) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [status, pathname, router]);

  const refresh = useCallback(() => {
    api<Badges>('/admin/badges').then(setBadges, () => {});
  }, []);
  useEffect(() => {
    if (!allowed) return;
    refresh();
    const t = setInterval(refresh, 60_000);
    return () => clearInterval(t);
  }, [allowed, refresh]);

  if (status !== 'user' || !user) return <Loading label={status === 'guest' ? 'در حال انتقال به صفحهٔ ورود…' : undefined} />;
  if (!allowed)
    return (
      <div className={styles.denied}>
        <Icon name="lock" size={30} />
        <h1>پنل مدیریت</h1>
        <p>حساب تو به بخش مدیریت دسترسی نداره. اگه فکر می‌کنی باید داشته باشه، با مدیر سایت تماس بگیر.</p>
        <div className={styles.deniedActions}>
          {canTeach(user) && <ButtonLink href="/teach">پنل مدرس</ButtonLink>}
          <ButtonLink href="/account" variant="secondary">
            پنل کاربری
          </ButtonLink>
        </div>
      </div>
    );

  const nav = ADMIN_NAV.filter((n) => has(user, ...n.perms));
  return (
    <BadgeCtx.Provider value={{ badges, refresh }}>
      <a href="#main" className="sr-only">
        رفتن به محتوای اصلی
      </a>
      <div className={styles.layout}>
        <aside className={`${styles.side} ${open ? styles.open : ''}`} id="admin-nav" aria-label="منوی پنل مدیریت">
          <div className={styles.brand}>
            <Logo height={34} href="/admin" label="پیشخوان پنل مدیریت" />
            <button type="button" className={styles.close} aria-label="بستن منو" onClick={() => setOpen(false)}>
              <Icon name="close" size={20} />
            </button>
          </div>
          <nav aria-label="بخش‌های پنل" className={styles.nav}>
            {nav.map((n) => {
              const count = n.badge ? (badges?.[n.badge] ?? 0) : 0;
              return (
                <Link key={n.href} href={n.href} className={styles.item} aria-current={adminActive(pathname, n.href) ? 'page' : undefined}>
                  <Icon name={n.icon} size={18} />
                  <span>{n.label}</span>
                  {count > 0 && (
                    <b className={styles.count} aria-label={`${faDigits(count)} مورد در انتظار`}>
                      {faDigits(count > 99 ? '99+' : count)}
                    </b>
                  )}
                </Link>
              );
            })}
          </nav>
          <div className={styles.foot}>
            <div className={styles.me}>
              <Avatar user={user} size={36} />
              <span>
                <strong>{fullName(user)}</strong>
                <small className="ltr">{user.phone}</small>
              </span>
            </div>
            <Link href="/" className={styles.item}>
              <Icon name="eye" size={18} />
              مشاهدهٔ سایت
            </Link>
            <Link href="/account" className={styles.item}>
              <Icon name="user" size={18} />
              پنل کاربری
            </Link>
            <button
              type="button"
              className={styles.item}
              onClick={() => {
                leaving.current = true;
                router.replace('/');
                void logout();
              }}
            >
              <Icon name="logout" size={18} />
              خروج
            </button>
          </div>
        </aside>
        {open && <button type="button" className={styles.scrim} aria-label="بستن منو" onClick={() => setOpen(false)} />}
        <div className={styles.main}>
          <div className={styles.mobileBar}>
            <button type="button" className={styles.burger} aria-label="منوی پنل" aria-expanded={open} aria-controls="admin-nav" onClick={() => setOpen(true)}>
              <Icon name="menu" size={20} />
            </button>
            <Logo height={30} href="/admin" label="پیشخوان پنل مدیریت" />
            <ThemeToggle />
          </div>
          <main id="main" className={styles.content}>
            {children}
          </main>
        </div>
      </div>
    </BadgeCtx.Provider>
  );
}

/** The top of every admin page: breadcrumb, title and the page's main actions. */
export function AdminHead({ title, crumbs = [], children }: { title: string; crumbs?: { href?: string; label: string }[]; children?: React.ReactNode }) {
  return (
    <header className={styles.head}>
      <div>
        <nav aria-label="مسیر" className={styles.crumbs}>
          <Link href="/admin">پنل مدیریت</Link>
          {crumbs.map((c) => (
            <span key={c.label}>
              {' / '}
              {c.href ? <Link href={c.href}>{c.label}</Link> : c.label}
            </span>
          ))}
        </nav>
        <h1>{title}</h1>
      </div>
      <div className={styles.headActions}>
        {children}
        <span className={styles.theme}>
          <ThemeToggle />
        </span>
      </div>
    </header>
  );
}
