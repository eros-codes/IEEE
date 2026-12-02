import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Results } from '@/components/admin/events/Results';

export const metadata: Metadata = { title: 'تیم‌ها و نتایج' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense>
      <Results id={id} />
    </Suspense>
  );
}
