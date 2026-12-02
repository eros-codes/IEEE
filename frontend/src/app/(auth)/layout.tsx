import Link from 'next/link';
import { Logo } from '@/components/layout/Logo';
import { SlimFooter } from '@/components/layout/Footer';
import { Icon } from '@/components/ui/Icon';
import styles from './auth.module.css';

/** Sign-in pages: no main menu (fewer ways out of the form), but always a way back to the site. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className={styles.top}>
        <Logo height={36} />
        <Link href="/" className={styles.back}>
          بازگشت به سایت
          <Icon name="arrowBack" size={14} />
        </Link>
      </header>
      <main className={styles.main}>{children}</main>
      <SlimFooter />
    </>
  );
}
