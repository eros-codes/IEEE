import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Payments } from '@/components/admin/money/Payments';

export const metadata: Metadata = { title: 'پرداخت‌ها' };

export default function Page() {
  return (
    <Suspense>
      <Payments />
    </Suspense>
  );
}
