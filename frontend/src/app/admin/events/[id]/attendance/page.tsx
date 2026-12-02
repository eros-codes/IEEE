import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Attendance } from '@/components/admin/events/Attendance';

export const metadata: Metadata = { title: 'حضور و غیاب' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense>
      <Attendance id={id} />
    </Suspense>
  );
}
