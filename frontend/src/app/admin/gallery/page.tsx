import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Albums } from '@/components/admin/gallery/Gallery';

export const metadata: Metadata = { title: 'گالری' };

export default function Page() {
  return (
    <Suspense>
      <Albums />
    </Suspense>
  );
}
