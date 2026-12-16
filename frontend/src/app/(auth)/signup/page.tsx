import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SignupWizard } from '@/components/auth/SignupWizard';
import { Loading } from '@/components/ui/Spinner';

export const metadata: Metadata = {
  title: 'ثبت‌نام',
  description: 'ساخت حساب کاربری در سایت انجمن علمی دانشجویی و شاخهٔ دانشجویی IEEE دانشگاه تبریز.',
  robots: { index: false, follow: true },
};

export default function SignupPage() {
  return (
    <Suspense fallback={<Loading />}>
      <SignupWizard />
    </Suspense>
  );
}
