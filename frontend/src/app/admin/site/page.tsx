import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SiteContent } from '@/components/admin/site/SiteContent';

export const metadata: Metadata = { title: 'صفحه‌های شاخه' };

export default function Page() {
  return (
    <Suspense>
      <SiteContent />
    </Suspense>
  );
}
