import type { Metadata } from 'next';
import { Dashboard } from '@/components/admin/Dashboard';

export const metadata: Metadata = { title: 'پیشخوان' };

export default function Page() {
  return <Dashboard />;
}
