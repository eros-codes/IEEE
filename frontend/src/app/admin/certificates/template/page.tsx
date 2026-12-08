import type { Metadata } from 'next';
import { CertTemplate } from '@/components/admin/certificates/CertTemplate';

export const metadata: Metadata = { title: 'قالب گواهی' };

export default function Page() {
  return <CertTemplate />;
}
