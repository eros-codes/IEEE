import type { Metadata } from 'next';
import { CoursePage } from '@/components/admin/courses/CoursePage';

export const metadata: Metadata = { title: 'دوره' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CoursePage key={id} id={id} />;
}
