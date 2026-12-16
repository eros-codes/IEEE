import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Articles } from '@/components/admin/Articles';

export const metadata: Metadata = { title: 'مقاله‌های ارسالی' };

export default function Page() {
  return (
    <Suspense>
      <Articles />
    </Suspense>
  );
}
