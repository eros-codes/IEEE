import type { Metadata } from 'next';
import { MyEvents } from '@/components/account/MyEvents';

export const metadata: Metadata = { title: 'رویدادهای من' };

export default function Page() {
  return <MyEvents />;
}
