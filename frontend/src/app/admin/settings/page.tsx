import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SiteSettings } from '@/components/admin/settings/Settings';

export const metadata: Metadata = { title: 'تنظیمات سایت' };

export default function Page() {
  return (
    <Suspense>
      <SiteSettings />
    </Suspense>
  );
}
