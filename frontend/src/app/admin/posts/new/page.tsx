import type { Metadata } from 'next';
import { PostEditor } from '@/components/admin/posts/PostEditor';

export const metadata: Metadata = { title: 'نوشتهٔ جدید' };

export default function Page() {
  return <PostEditor />;
}
