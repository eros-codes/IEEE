import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Invites } from '@/components/admin/Invites';

export const metadata: Metadata = { title: 'دعوت‌نامه‌ها' };

export default function Page() {
  return (
    <Suspense>
      <Invites />
    </Suspense>
  );
}
