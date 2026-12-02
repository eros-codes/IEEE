import type { Metadata } from 'next';
import { Membership } from '@/components/account/Membership';

export const metadata: Metadata = { title: 'عضویت' };

export default function Page() {
  return <Membership />;
}
