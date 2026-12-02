import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PostsList } from '@/components/admin/posts/PostsList';

export const metadata: Metadata = { title: 'اخبار و وبلاگ' };

export default function Page() {
  return (
    <Suspense>
      <PostsList />
    </Suspense>
  );
}
