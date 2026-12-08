import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SecurityPage } from '@/components/admin/security/Security';

export const metadata: Metadata = { title: 'امنیت و گزارش‌ها' };

export default function Page() {
  return (
    <Suspense>
      <SecurityPage />
    </Suspense>
  );
}
