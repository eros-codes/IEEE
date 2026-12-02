import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Learn } from '@/components/courses/Learn';
import { Loading } from '@/components/ui/Spinner';

export const metadata: Metadata = { title: 'یادگیری', robots: { index: false, follow: false } };

export default async function LearnPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <Suspense fallback={<Loading />}>
      <Learn slug={decodeURIComponent(slug)} />
    </Suspense>
  );
}
