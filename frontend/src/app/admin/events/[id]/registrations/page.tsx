import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Registrations } from '@/components/admin/events/Registrations';

export const metadata: Metadata = { title: 'ثبت‌نام‌ها' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense>
      <Registrations id={id} />
    </Suspense>
  );
}
