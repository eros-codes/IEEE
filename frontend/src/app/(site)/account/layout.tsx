import type { Metadata } from 'next';
import { AccountShell } from '@/components/account/AccountShell';

export const metadata: Metadata = {
  title: { default: 'حساب کاربری', template: '%s | حساب کاربری' },
  robots: { index: false, follow: false },
};

/** Personal pages: rendered in the browser from the user's own session, never cached on the server. */
export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return <AccountShell>{children}</AccountShell>;
}
