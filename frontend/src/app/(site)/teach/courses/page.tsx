import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TeachCourses } from '@/components/teach/TeachCourses';

export const metadata: Metadata = { title: 'دوره‌های من' };

export default function Page() {
  return (
    <Suspense>
      <TeachCourses />
    </Suspense>
  );
}
