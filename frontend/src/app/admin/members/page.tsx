import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Members } from '@/components/admin/Members';

export const metadata: Metadata = { title: 'درخواست‌های عضویت' };

export default function Page() {
  return (
    <Suspense>
      <Members />
    </Suspense>
  );
}
