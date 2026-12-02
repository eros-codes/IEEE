import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TeachExam } from '@/components/teach/TeachExam';

export const metadata: Metadata = { title: 'سؤال‌های آزمون' };

export default function Page() {
  return (
    <Suspense>
      <TeachExam />
    </Suspense>
  );
}
