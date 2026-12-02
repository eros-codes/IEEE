import type { Metadata } from 'next';
import { Suspense } from 'react';
import { EventsList } from '@/components/admin/events/EventsList';

export const metadata: Metadata = { title: 'رویدادها' };

export default function Page() {
  return (
    <Suspense>
      <EventsList />
    </Suspense>
  );
}
