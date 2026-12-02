import type { Metadata } from 'next';
import { EventEditor } from '@/components/admin/events/EventEditor';

export const metadata: Metadata = { title: 'ویرایش رویداد' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EventEditor key={id} id={id} />;
}
