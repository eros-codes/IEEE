import type { Metadata } from 'next';
import { Payouts } from '@/components/admin/money/Payouts';

export const metadata: Metadata = { title: 'تسویه با مدرس‌ها' };

export default function Page() {
  return <Payouts />;
}
