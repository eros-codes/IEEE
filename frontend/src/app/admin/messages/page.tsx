import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Inbox } from '@/components/admin/inbox/Inbox';

export const metadata: Metadata = { title: 'پیام‌ها' };

export default function Page() {
  return (
    <Suspense>
      <Inbox />
    </Suspense>
  );
}
