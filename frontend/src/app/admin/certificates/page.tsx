import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Certificates } from '@/components/admin/certificates/Certificates';

export const metadata: Metadata = { title: 'گواهی‌ها' };

export default function Page() {
  return (
    <Suspense>
      <Certificates />
    </Suspense>
  );
}
