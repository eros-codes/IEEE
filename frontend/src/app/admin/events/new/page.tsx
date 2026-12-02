import type { Metadata } from 'next';
import { EventEditor } from '@/components/admin/events/EventEditor';

export const metadata: Metadata = { title: 'رویداد جدید' };

export default function Page() {
  return <EventEditor />;
}
