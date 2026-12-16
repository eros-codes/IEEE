import type { Metadata } from 'next';
import { MyArticles } from '@/components/account/MyArticles';

export const metadata: Metadata = { title: 'مقاله‌ها' };

export default function Page() {
  return <MyArticles />;
}
