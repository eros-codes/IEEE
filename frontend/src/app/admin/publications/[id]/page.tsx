import type { Metadata } from 'next';
import { PublicationItems } from '@/components/admin/publications/Publications';

export const metadata: Metadata = { title: 'نشریه و پادکست' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PublicationItems key={id} id={id} />;
}
