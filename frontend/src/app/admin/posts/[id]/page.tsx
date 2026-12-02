import type { Metadata } from 'next';
import { PostEditor } from '@/components/admin/posts/PostEditor';

export const metadata: Metadata = { title: 'ویرایش مطلب' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PostEditor key={id} id={id} />;
}
