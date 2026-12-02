import type { Metadata } from 'next';
import { TeachDashboard } from '@/components/teach/TeachDashboard';

export const metadata: Metadata = { title: { absolute: 'پیشخوان مدرس' } };

export default function Page() {
  return <TeachDashboard />;
}
