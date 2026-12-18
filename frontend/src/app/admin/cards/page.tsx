import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Cards } from '@/components/admin/cards/Cards';

export const metadata: Metadata = { title: 'کارت‌های عضویت' };

export default function Page() {
  return (
    <Suspense>
      <Cards />
    </Suspense>
  );
}
