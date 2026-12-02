import type { Metadata } from 'next';
import { Discounts } from '@/components/admin/Discounts';

export const metadata: Metadata = { title: 'کدهای تخفیف' };

export default function Page() {
  return <Discounts />;
}
