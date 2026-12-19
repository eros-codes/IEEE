'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { fullName, useAuth } from '@/contexts/AuthContext';
import { ButtonLink } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { LangSwitch } from './LangSwitch';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';
import { useFeatures } from '@/contexts/FeaturesContext';
import { withFeatures } from '@/lib/features';
import { ACCOUNT_NAV, MAIN_NAV, MAIN_NAV_EN, isActive } from './nav';
import { Avatar } from './Avatar';
import styles from './Header.module.css';
import { usePageToggle } from '@/lib/hooks';

const FA = {
  menu: 'منوی اصلی',
  open: 'باز کردن منو',
  close: 'بستن منو',
  dialog: 'منو',
  login: 'ورود',
  join: 'عضو شو',
  account: 'حساب کاربری من',
  logout: 'خروج',
  home: 'صفحهٔ اصلی',
};
const EN: typeof FA = {
  menu: 'Main menu',
  open: 'Open menu',
  close: 'Close menu',
  dialog: 'Menu',
  login: 'Log in',
  join: 'Join',
  account: 'My account',
  logout: 'Log out',
  home: 'IEEE Student Branch, University of Tabriz — home',
};
type T = typeof FA;

/** The site header. `en` is the English pages' version: English menu, no search. «EN / فا» leads to the same page in the other language. */
export function Header({ en }: { en?: boolean }) {
  const t = en ? EN : FA;
  const features = useFeatures();
  const nav = withFeatures<{ href: string; label: string }>(en ? MAIN_NAV_EN : MAIN_NAV, features);
  const pathname = usePathname();
  const [open, setOpen] = usePageToggle(); // closes on navigation

  // close the mobile menu on navigation

  return (
    <header className={styles.header}>
      <div className={`wrap ${styles.bar}`}>
        <Logo height={40} href={en ? '/en' : '/'} label={t.home} />
        <nav aria-label={t.menu} className={styles.nav}>
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className={styles.link} aria-current={isActive(pathname, n.href) ? 'page' : undefined}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className={styles.actions}>
          {!en && (
            <Link href="/search" className={styles.iconBtn} aria-label="جستجو در سایت" aria-current={pathname === '/search' ? 'page' : undefined}>
              <Icon name="search" size={19} />
            </Link>
          )}
          <LangSwitch />
          <ThemeToggle en={en} />
          <AuthSlot t={t} en={en} />
          <button type="button" className={`${styles.iconBtn} ${styles.burger}`} aria-label={t.open} aria-expanded={open} aria-controls="mobile-menu" onClick={() => setOpen(true)}>
            <Icon name="menu" size={20} />
          </button>
        </div>
      </div>
      {open && <MobileMenu pathname={pathname} onClose={() => setOpen(false)} t={t} nav={nav} home={en ? '/en' : '/'} />}
    </header>
  );
}

function AuthSlot({ t, en }: { t: T; en?: boolean }) {
  const { status, user } = useAuth();
  if (status === 'user' && user) return <UserMenu t={t} en={en} />;
  // while loading, keep the guest buttons' space (they're hidden by CSS if a session cookie exists)
  return (
    <div className={styles.guest} data-guest-only aria-hidden={status === 'loading' ? true : undefined}>
      <ButtonLink href="/login" variant="secondary">
        {t.login}
      </ButtonLink>
      <ButtonLink href="/signup">{t.join}</ButtonLink>
    </div>
  );
}

function UserMenu({ t, en }: { t: T; en?: boolean }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = usePageToggle(); // closes on navigation
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, setOpen]);

  if (!user) return null;
  return (
    <div className={styles.user} ref={box}>
      <button type="button" className={styles.userBtn} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Avatar user={user} size={34} />
        <span className={styles.userName} dir="auto">
          {user.firstNameFa}
        </span>
        <Icon name="chevronDown" size={16} />
      </button>
      {open && (
        <div className={styles.dropdown} role="menu">
          <div className={styles.dropHead}>
            <strong dir="auto">{fullName(user)}</strong>
            <span className="ltr">{user.phone}</span>
          </div>
          {(en ? [{ href: '/account', label: t.account, icon: 'home' as const }] : ACCOUNT_NAV).map((n) => (
            <Link key={n.href} href={n.href} role="menuitem" className={styles.dropItem}>
              <Icon name={n.icon} size={18} />
              {n.label}
            </Link>
          ))}
          <button type="button" role="menuitem" className={styles.dropItem} onClick={() => void logout()}>
            <Icon name="logout" size={18} />
            {t.logout}
          </button>
        </div>
      )}
    </div>
  );
}

function MobileMenu({ pathname, onClose, t, nav, home }: { pathname: string; onClose: () => void; t: T; nav: readonly { href: string; label: string }[]; home: string }) {
  const { status, user, logout } = useAuth();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current?.querySelector<HTMLElement>('button, a')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      // keep Tab inside the menu
      if (e.key === 'Tab' && panel.current) {
        const items = [...panel.current.querySelectorAll<HTMLElement>('a, button')];
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div id="mobile-menu" className={styles.mobile} role="dialog" aria-modal="true" aria-label={t.dialog} ref={panel}>
      <div className={`wrap ${styles.mobileHead}`}>
        <Logo height={34} href={home} label={t.home} />
        <button type="button" className={styles.iconBtn} aria-label={t.close} onClick={onClose}>
          <Icon name="close" size={20} />
        </button>
      </div>
      <div className={`wrap ${styles.mobileBody}`}>
        <nav aria-label={t.menu} className={styles.mobileNav}>
          {nav.map((n) => (
            <Link key={n.href} href={n.href} aria-current={isActive(pathname, n.href) ? 'page' : undefined}>
              {n.label}
            </Link>
          ))}
        </nav>
        {status === 'user' && user ? (
          <div className={styles.mobileUser}>
            <Link href="/account" className={styles.mobileUserCard}>
              <Avatar user={user} size={40} />
              <span>
                <strong dir="auto">{fullName(user)}</strong>
                <small>{t.account}</small>
              </span>
            </Link>
            <button type="button" className={styles.mobileLogout} onClick={() => void logout()}>
              <Icon name="logout" size={18} />
              {t.logout}
            </button>
          </div>
        ) : (
          <div className={styles.mobileCta}>
            <ButtonLink href="/signup" full>
              {t.join}
            </ButtonLink>
            <ButtonLink href="/login" variant="secondary" full>
              {t.login}
            </ButtonLink>
          </div>
        )}
      </div>
    </div>
  );
}
