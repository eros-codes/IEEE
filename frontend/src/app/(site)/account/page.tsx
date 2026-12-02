import type { Metadata } from 'next';
import { Dashboard } from '@/components/account/Dashboard';

export const metadata: Metadata = { title: 'پیشخوان' };

export default function DashboardPage() {
  return <Dashboard />;
}
