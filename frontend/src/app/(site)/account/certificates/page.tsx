import type { Metadata } from 'next';
import { MyCertificates } from '@/components/account/MyCertificates';

export const metadata: Metadata = { title: 'گواهی‌ها' };

export default function Page() {
  return <MyCertificates />;
}
