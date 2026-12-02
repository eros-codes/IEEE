import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PaymentResult } from '@/components/payments/PaymentResult';
import { Loading } from '@/components/ui/Spinner';

export const metadata: Metadata = {
  title: 'نتیجهٔ پرداخت',
  robots: { index: false, follow: false },
};

export default function PaymentResultPage() {
  return (
    <Suspense fallback={<Loading />}>
      <PaymentResult />
    </Suspense>
  );
}
