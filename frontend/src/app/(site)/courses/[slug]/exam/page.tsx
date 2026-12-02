import type { Metadata } from 'next';
import { Exam } from '@/components/courses/Exam';

export const metadata: Metadata = { title: 'آزمون پایانی', robots: { index: false, follow: false } };

export default async function ExamPage({ params }: { params: Promise<{ slug: string }> }) {
  return <Exam slug={decodeURIComponent((await params).slug)} />;
}
