import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TeachEarnings } from '@/components/teach/TeachEarnings';

export const metadata: Metadata = { title: 'درآمد و تسویه' };

export default function Page() {
  return (
    <Suspense>
      <TeachEarnings />
    </Suspense>
  );
}
