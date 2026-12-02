import type { Metadata } from 'next';
import { ElectionPage } from '@/components/admin/elections/Elections';

export const metadata: Metadata = { title: 'انتخابات' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ElectionPage key={id} id={id} />;
}
