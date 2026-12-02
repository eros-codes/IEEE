import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TeachStudents } from '@/components/teach/TeachStudents';

export const metadata: Metadata = { title: 'دانشجوها' };

export default function Page() {
  return (
    <Suspense>
      <TeachStudents />
    </Suspense>
  );
}
