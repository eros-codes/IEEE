import type { Metadata } from 'next';
import { Publications } from '@/components/admin/publications/Publications';

export const metadata: Metadata = { title: 'نشریه و پادکست' };

export default function Page() {
  return <Publications />;
}
