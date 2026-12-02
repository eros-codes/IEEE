import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Submissions } from '@/components/admin/events/Submissions';

export const metadata: Metadata = { title: 'داوری آثار' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense>
      <Submissions id={id} />
    </Suspense>
  );
}
