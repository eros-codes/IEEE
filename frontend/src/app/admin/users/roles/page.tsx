import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Roles } from '@/components/admin/Roles';

export const metadata: Metadata = { title: 'نقش‌ها و دسترسی‌ها' };

export default function Page() {
  return (
    <Suspense>
      <Roles />
    </Suspense>
  );
}
