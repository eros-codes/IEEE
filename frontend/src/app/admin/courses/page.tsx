import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CoursesList } from '@/components/admin/courses/CoursesList';

export const metadata: Metadata = { title: 'دوره‌ها' };

export default function Page() {
  return (
    <Suspense>
      <CoursesList />
    </Suspense>
  );
}
