import type { Metadata } from 'next';
import { TeachShell } from '@/components/teach/TeachShell';

export const metadata: Metadata = {
  title: { default: 'پنل مدرس', template: '%s | پنل مدرس' },
  robots: { index: false, follow: false },
};

/** The instructor panel: rendered in the browser from the instructor's own session, never cached on the server. */
export default function TeachLayout({ children }: { children: React.ReactNode }) {
  return <TeachShell>{children}</TeachShell>;
}
