import type { Metadata } from 'next';
import { ElectionsList } from '@/components/admin/elections/Elections';

export const metadata: Metadata = { title: 'انتخابات' };

export default function Page() {
  return <ElectionsList />;
}
