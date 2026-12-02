import type { Metadata } from 'next';
import { CourseEditor } from '@/components/teach/CourseEditor';

export const metadata: Metadata = { title: 'ویرایش دوره' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CourseEditor id={id} />;
}
