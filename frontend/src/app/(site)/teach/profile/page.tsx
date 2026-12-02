import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TeachProfile } from '@/components/teach/TeachProfile';

export const metadata: Metadata = { title: 'پروفایل مدرس' };

export default function Page() {
  return (
    <Suspense>
      <TeachProfile />
    </Suspense>
  );
}
